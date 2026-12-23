import {
  type AbstractEngine,
  AbstractMesh,
  AnimationGroup,
  CascadedShadowGenerator,
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  DynamicTexture,
  Effect,
  Engine,
  FreeCamera,
  HDRCubeTexture,
  HDRTools,
  HemisphericLight,
  ImageProcessingConfiguration,
  LensFlare,
  LensFlareSystem,
  LinesMesh,
  Material,
  Matrix,
  Mesh,
  MeshBuilder,
  MeshoptCompression,
  type Observer,
  PBRMaterial,
  PointLight,
  PostProcess,
  Quaternion,
  RawTexture,
  Ray,
  Scene,
  SceneLoader,
  ShaderMaterial,
  ShadowGenerator,
  SSAO2RenderingPipeline,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  VertexBuffer,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { createAnimatedFlagstick, type AnimatedFlagstickRig } from './animatedFlagstick';
import { PGA_TOUR_CLUBS, recommendClubIndex, type GolfClub, type ShotShapeMode } from './clubs';
import { createCoastalSeaScenery, type CoastalSeaSceneryRig } from './coastalSeaProps';
import { ContactShadowSystem } from './contactShadows';
import { createDistantBirdFlocks, type DistantBirdFlocksRig } from './distantBirdFlocks';
import { createFlyingGolfTee, type FlyingGolfTeeRig } from './flyingGolfTee';
import {
  createHazardStakesAndDropZone,
  type HazardStakesAndDropZoneRig,
} from './hazardStakesAndDropZone';
import {
  bakeCourseMaterialSeamUV2,
  createCourseSeamBlendController,
  type CourseSeamBlendController,
} from './materialSeamBlender';
import { createMenuFlybyClouds, type MenuFlybyCloudsRig } from './menuFlybyClouds';
import {
  createChunkedPineForestScatter,
  type ExtraIslandPineSpec,
  type PineForestScatterRig,
} from './pineForestScatter';
import {
  createPlayerCustomizer,
  DEFAULT_PLAYER_APPEARANCE,
  type PlayerAppearanceSettings,
  type PlayerCustomizerRig,
} from './playerCustomizer';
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
  computeActualLaunchDeg,
  createIdleBallState,
  launchGolfBall,
  predictShotLanding,
  stepGolfBall,
  type BallSimState,
  type TerrainSample,
  type TreeCollisionHit,
} from './golfPhysics';
import { GreenBreakGrid } from './greenGrid';
import {
  SceneMaterialInspector,
  type EditableMaterialParams,
  type SceneMaterialItem,
} from './sceneMaterialInspector';
import { bakeWaterShoreMap, createStylizedWater, type StylizedWaterRig } from './stylizedWater';
import { TurfImpactFxSystem } from './turfImpactFx';
import {
  createParametricGreenMaterial,
  createRealisticFringeMaterial,
  createStylizedBankMaterial,
  createStylizedBunkerFringeMaterial,
  createStylizedBunkerSandMaterial,
  createStylizedRoughGrassMaterial,
  DEFAULT_BANK_MATERIAL,
  DEFAULT_BUNKER_FRINGE,
  DEFAULT_BUNKER_SAND,
  DEFAULT_FRINGE_TURF,
  DEFAULT_GREEN_TURF,
  DEFAULT_ROUGH_GRASS,
  DEFAULT_TEE_INNER_TURF,
  DEFAULT_TEE_OUTER_TURF,
  type BankMaterialSettings,
  type BunkerFringeSettings,
  type BunkerSandSettings,
  type FringeTurfSettings,
  type GreenTurfSettings,
  type ParametricGreenRig,
  type RealisticFringeRig,
  type RoughGrassSettings,
  type StylizedBankRig,
  type StylizedBunkerFringeRig,
  type StylizedBunkerSandRig,
  type StylizedRoughGrassRig,
} from './turfMaterials';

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

export type CameraMode = 'address' | 'scout' | 'putting' | 'green_inspect' | 'green_orbit' | 'map_overhead';

export interface MapInspectTip {
  badge: string;
  title: string;
  tip: string;
  accent: 'green' | 'gold' | 'cyan' | 'amber';
  worldXZ: { x: number; z: number };
  distFromTeeM: number;
  distToPinM: number;
  distFromBallM: number;
}

export type ShotCurveMode = 'straight' | 'draw' | 'fade';

export type SwingStyleMode = 'classic' | 'flow';

export type HdriPresetId = 'morning' | 'puresky_2k' | 'golden' | 'sunset' | 'anime_sky';

export interface LightingSettings {
  hdriPreset: HdriPresetId;
  /** Time of day in decimal hours (6.0 = 06:00 Dawn .. 12.5 = Noon .. 19.0 = Sunset) */
  timeOfDayHour: number;
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  sunIntensity: number;
  hdriIntensity: number;
  exposure: number;
  fogDensity: number;
  /** Sky dome vertical UV cloud zoom (0.45 = giant dramatic clouds .. 1.0 = original, IBL untouched!) */
  skyCloudScale: number;
  /** Pulls higher HDRI clouds downward into view (-0.20 .. +0.30, IBL lighting completely unchanged!) */
  skyVerticalOffset: number;
}

export interface TimeOfDayPresetConfig {
  id: HdriPresetId;
  label: string;
  clockLabel: string;
  hdrUrl: string;
  settings: LightingSettings;
  fogHex: string;
}

export const TIME_OF_DAY_PRESETS: TimeOfDayPresetConfig[] = [
  {
    id: 'morning',
    label: 'Morning Mist (2K)',
    clockLabel: '07:30',
    hdrUrl: '/assets/hdri/wallace_morning_2k.hdr',
    fogHex: '#c6dff2',
    settings: {
      hdriPreset: 'morning',
      timeOfDayHour: 7.5,
      sunAzimuthDeg: 118,
      sunElevationDeg: 19,
      sunIntensity: 2.15,
      hdriIntensity: 0.76,
      exposure: 0.96,
      fogDensity: 0.0044,
      skyCloudScale: 1.0,
      skyVerticalOffset: 0.05,
    },
  },
  {
    id: 'puresky_2k',
    label: 'Kloofendal PureSky (2K)',
    clockLabel: '10:30',
    hdrUrl: '/assets/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr',
    fogHex: '#dbe8f2',
    settings: {
      hdriPreset: 'puresky_2k',
      timeOfDayHour: 10.5,
      sunAzimuthDeg: 126,
      sunElevationDeg: 27,
      sunIntensity: 2.55,
      hdriIntensity: 0.68,
      exposure: 1.0,
      fogDensity: 0.0034,
      skyCloudScale: 1.0,
      skyVerticalOffset: 0.05,
    },
  },
  {
    id: 'golden',
    label: 'Golden Hour (2K)',
    clockLabel: '17:15',
    hdrUrl: '/assets/hdri/wallace_golden_2k.hdr',
    fogHex: '#e8c49c',
    settings: {
      hdriPreset: 'golden',
      timeOfDayHour: 17.25,
      sunAzimuthDeg: 238,
      sunElevationDeg: 17,
      sunIntensity: 2.32,
      hdriIntensity: 0.68,
      exposure: 0.97,
      fogDensity: 0.0042,
      skyCloudScale: 1.0,
      skyVerticalOffset: 0.05,
    },
  },
  {
    id: 'sunset',
    label: 'Alpine Sunset (2K)',
    clockLabel: '18:45',
    hdrUrl: '/assets/hdri/wallace_sunset_2k.hdr',
    fogHex: '#d8a08c',
    settings: {
      hdriPreset: 'sunset',
      timeOfDayHour: 18.75,
      sunAzimuthDeg: 266,
      sunElevationDeg: 10,
      sunIntensity: 2.02,
      hdriIntensity: 0.72,
      exposure: 0.99,
      fogDensity: 0.0046,
      skyCloudScale: 1.0,
      skyVerticalOffset: 0.05,
    },
  },
  {
    id: 'anime_sky',
    label: 'Anime Sky (4K)',
    clockLabel: '11:00',
    hdrUrl: '/assets/hdri/animestyled_hdr.hdr',
    fogHex: '#b8d6ee',
    settings: {
      hdriPreset: 'anime_sky',
      timeOfDayHour: 11.0,
      sunAzimuthDeg: 168,
      sunElevationDeg: 36,
      sunIntensity: 2.35,
      hdriIntensity: 0.68,
      exposure: 0.96,
      fogDensity: 0.0035,
      skyCloudScale: 1.0,
      skyVerticalOffset: 0.05,
    },
  },
];

export interface MinimapTreeMarker {
  x: number;
  z: number;
  r: number;
  kind: 'pine' | 'leaf' | 'blossom';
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
  trees: MinimapTreeMarker[];
  coastalRocks: Array<{ x: number; z: number; r: number }>;
}

export interface ShotResultBanner {
  title: string;
  subtitle: string;
  accent: 'gold' | 'green' | 'cyan' | 'red';
}

export interface CameraSettings {
  /** Shot/Address camera distance behind ball in metres (5.0 .. 16.0) */
  shotBackDist: number;
  /** Shot/Address camera height above ball in metres (1.2 .. 7.0) */
  shotHeightM: number;
  /** Shot/Address camera horizontal side offset in metres (-3.0 .. 3.0) */
  shotSideOffsetM: number;
  /** Shot/Address look-target Y offset (-6.0 .. 4.0 — lower lifts player higher above bottom HUD!) */
  shotTargetY: number;
  /** Putting camera distance behind ball in metres (1.5 .. 8.0) */
  puttBackDist: number;
  /** Putting camera height above ball in metres (0.6 .. 4.0) */
  puttHeightM: number;
  /** Putting look-target Y offset (-3.0 .. 2.0) */
  puttTargetY: number;
  /** Camera vertical FOV in degrees (34 .. 68) */
  fovDeg: number;
  /** Pullback camera button: distance pulled backward in metres (1.5 .. 16.0, default 5.0) */
  pullbackBackM: number;
  /** Pullback camera button: height lifted upward in metres (0.0 .. 10.0, default 2.0) */
  pullbackUpM: number;
  /** Pullback camera button: seconds to stay pulled back before returning (0.5 .. 8.0, default 3.0) */
  pullbackHoldSec: number;
  /** Mobile Shot/Address camera distance behind ball in metres (5.0 .. 18.0) */
  mobileShotBackDist: number;
  /** Mobile Shot/Address camera height above ball in metres (1.0 .. 8.0) */
  mobileShotHeightM: number;
  /** Mobile Shot/Address camera horizontal side offset in metres (-3.5 .. 3.5) */
  mobileShotSideOffsetM: number;
  /** Mobile Shot/Address look-target Y offset (-8.0 .. 4.0) */
  mobileShotTargetY: number;
  /** Mobile Putting camera distance behind ball in metres (1.5 .. 9.0) */
  mobilePuttBackDist: number;
  /** Mobile Putting camera height above ball in metres (0.4 .. 4.5) */
  mobilePuttHeightM: number;
  /** Mobile Putting look-target Y offset (-4.0 .. 2.0) */
  mobilePuttTargetY: number;
  /** Mobile camera vertical FOV in degrees (34 .. 72) */
  mobileFovDeg: number;
  /** Dev Zone helper: preview Mobile Camera profile live even while testing on Desktop! */
  previewMobileCamOnDesktop: boolean;
}

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  shotBackDist: 6.8,
  shotHeightM: 2.2,
  shotSideOffsetM: 0.55,
  shotTargetY: -2.7,
  puttBackDist: 4.8,
  puttHeightM: 1.1,
  puttTargetY: -0.35,
  fovDeg: 50,
  pullbackBackM: 5.0,
  pullbackUpM: 2.0,
  pullbackHoldSec: 3.0,
  mobileShotBackDist: 5.0,
  mobileShotHeightM: 2.35,
  mobileShotSideOffsetM: 0.25,
  mobileShotTargetY: -3.0,
  mobilePuttBackDist: 3.0,
  mobilePuttHeightM: 1.3,
  mobilePuttTargetY: -0.7,
  mobileFovDeg: 41,
  previewMobileCamOnDesktop: false,
};

export interface PostProcessSettings {
  fogEnabled: boolean;
  fogDensity: number;
  fogTintHex: string;
  fogUseAutoColor: boolean;
  bloomEnabled: boolean;
  bloomWeight: number;
  bloomThreshold: number;
  bloomKernel: number;
  lensFlareEnabled: boolean;
  lensFlareIntensity: number;
  vignetteEnabled: boolean;
  vignetteWeight: number;
  chromaticEnabled: boolean;
  chromaticAmount: number;
  grainEnabled: boolean;
  grainIntensity: number;
  sharpenEnabled: boolean;
  sharpenAmount: number;
  ssaoEnabled: boolean;
  ssaoStrength: number;
  pixelArtEnabled: boolean;
  /** Screen pixel block size (2..6 px, default 3 retains crisp details!) */
  pixelArtSize: number;
  /** Retro palette quantization levels per channel (6..32, default 16) */
  pixelArtPaletteSteps: number;
  /** Crisp Sobel pixel outline ink strength (0..1, default 0.42) */
  pixelArtOutline: number;
}

export const DEFAULT_POST_PROCESS: PostProcessSettings = {
  fogEnabled: false,
  fogDensity: 0.0042,
  fogTintHex: '#c4d9eb',
  fogUseAutoColor: true,
  bloomEnabled: false,
  bloomWeight: 0.55,
  bloomThreshold: 0.48,
  bloomKernel: 72,
  lensFlareEnabled: false,
  lensFlareIntensity: 1.0,
  vignetteEnabled: false,
  vignetteWeight: 3.8,
  chromaticEnabled: false,
  chromaticAmount: 65,
  grainEnabled: false,
  grainIntensity: 22,
  sharpenEnabled: false,
  sharpenAmount: 0.65,
  ssaoEnabled: false,
  ssaoStrength: 1.0,
  pixelArtEnabled: false,
  pixelArtSize: 3,
  pixelArtPaletteSteps: 16,
  pixelArtOutline: 0.42,
};

export interface HoleLoadingOverlay {
  holeNumber: number;
  holeName: string;
  par: number;
  distanceM: number;
  progress: number;
  message: string;
}

export interface GameHudSnapshot {
  phase: GamePhase;
  loadProgress: number;
  loadMessage: string;
  /** Non-null while switching 2K Time-of-Day HDRI presets so nothing pops in individually */
  presetLoadingLabel: string | null;
  /** Non-null while transitioning/preloading a hole so all stakes, minimap & shaders are 100% warm before reveal */
  holeLoading: HoleLoadingOverlay | null;
  hole: HoleDefinition;
  holeDistanceM: number;
  holeDistancesByNumber: Record<number, number>;
  strokeNumber: number;
  distanceToPinM: number;
  elevationDeltaM: number;
  playsLikeM: number;
  lie: SurfaceType;
  lieLabel: string;
  clubIndex: number;
  club: GolfClub;
  shotShape: ShotShapeMode;
  /** Swing style: 'classic' (live backswing during meter) vs 'flow' (all 3 clicks first, then fluid proportional swing!) */
  swingStyle: SwingStyleMode;
  /** Optional Draw / Fade shot shaping mode ('straight' = zero intentional curve!) */
  shotCurveMode: ShotCurveMode;
  /** True while the 1-Click Curve Strength Bar is actively sweeping waiting for click to lock */
  shotCurveSelecting: boolean;
  /** Live curve sweep magnitude 0..1 while selecting */
  shotCurveSweep01: number;
  /** Locked signed curve amount (-1 = max Draw left .. 0 = pure Straight .. +1 = max Fade right) */
  shotCurveLockedAmount: number;
  /** Continuous height arrow offset in degrees (-5..+6) */
  launchHeightDeltaDeg: number;
  /** True real-world launch elevation angle in degrees matching BOTH Height Arrow & physics 1:1! */
  actualLaunchDeg: number;
  /** User-dialed extra backspin (0..1) via middle mouse scroll wheel backwards during the 50m flight window */
  userBackspin01: number;
  /** True when the current shot started >= 100m from the hole (eligible for in-flight backspin) */
  backspinEligible: boolean;
  /** True when ball is in flight, before 1st bounce, and <= 50m from the green/pin! */
  backspinWindowActive: boolean;
  windSpeedMs: number;
  windDirDeg: number;
  /** Wind arrow angle relative to current camera/aim direction (degrees, 0 = tailwind straight up) */
  windRelativeDeg: number;
  /** Swing meter state */
  meterPower01: number;
  meterLockedPower01: number | null;
  /** Unified seamless arc position u (0..1): SWEET_U = 0.16, Power = 0.16..0.96, Overshoot = 0.02..0.16 */
  meterPointerU: number;
  meterAccuracyPos: number; // -1 .. +1 (0 = dead center sweet spot)
  meterLockedAccuracy: number | null;
  lastShotQuality: string | null;
  lastCarryM: number;
  lastTotalM: number;
  lastApexM: number;
  cameraMode: CameraMode;
  mapInspectTip: MapInspectTip | null;
  pullbackActive: boolean;
  greenGridVisible: boolean;
  ballGridVisible: boolean;
  muted: boolean;
  lighting: LightingSettings;
  cameraSettings: CameraSettings;
  postProcess: PostProcessSettings;
  greenTurf: GreenTurfSettings;
  teeInnerTurf: GreenTurfSettings;
  teeOuterTurf: GreenTurfSettings;
  fringeTurf: FringeTurfSettings;
  roughGrass: RoughGrassSettings;
  bankMaterial: BankMaterialSettings;
  bunkerSand: BunkerSandSettings;
  bunkerFringe: BunkerFringeSettings;
  playerAppearance: PlayerAppearanceSettings;
  sceneMaterials: SceneMaterialItem[];
  selectedMaterialId: string | null;
  objectPickMode: boolean;
  minimap: MinimapData | null;
  ballXZ: { x: number; z: number };
  aimDirXZ: { x: number; z: number };
  predictedLandingXZ: { x: number; z: number };
  predictedCarryM: number;
  banner: ShotResultBanner | null;
  scoreLabel: string | null;
  fps: number;
}

// Unified seamless 3-Click Swing Arc coordinates (ZERO jump between Click 1 -> Click 2 -> Click 3!)
const ARC_MIN_U = 0.02;
const ARC_SWEET_U = 0.16;
const ARC_MAX_U = 0.96;
const powerToArcU = (p: number) =>
  ARC_SWEET_U + (Math.max(0, Math.min(1.04, p)) / 1.04) * (ARC_MAX_U - ARC_SWEET_U);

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

interface TreeMeshCollider {
  mesh: AbstractMesh;
  kind: 'trunk' | 'leaves';
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

interface OccludableProp {
  mesh: AbstractMesh;
  isRock: boolean;
  center: Vector3;
  radius: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface GraphicsHealthEvent {
  type: 'context_lost' | 'context_restored' | 'tab_paused' | 'fatal';
  message: string;
}

interface HoleRuntimeData {
  hole: HoleDefinition;
  teePos: Vector3;
  pinPos: Vector3;
  defaultPinPos: Vector3;
  greenPinBounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null;
  distanceM: number;
  bunkerMeshes: AbstractMesh[];
  holeMeshes: AbstractMesh[];
  flagNode: TransformNode | AbstractMesh | null;
  animatedFlagstick: AnimatedFlagstickRig | null;
  hazardStakesAndDropZone: HazardStakesAndDropZoneRig | null;
  minimapData: MinimapData | null;
}

const DRAW_BASE_COL = Color3.FromHexString('#1de9a6');
const DRAW_RIM_COL = Color3.FromHexString('#eafff7');
const FADE_BASE_COL = Color3.FromHexString('#ff9430');
const FADE_RIM_COL = Color3.FromHexString('#fff5d6');
const MIDDAY_MIST_COL = Color3.FromHexString('#c2d8ea');
const MORNING_MIST_COL = Color3.FromHexString('#c9dae8');
const GOLDEN_MIST_COL = Color3.FromHexString('#e8c49c');
const SUNSET_MIST_COL = Color3.FromHexString('#d8a08c');
const DIR_ARROW_ALBEDO_COL = Color3.FromHexString('#ffd652');
const DIR_ARROW_EMISSIVE_COL = Color3.FromHexString('#ffb824');
const PUTT_ARROW_BASE_COL = Color3.FromHexString('#ffca38');
const PUTT_ARROW_RIM_COL = Color3.FromHexString('#fff9d6');
const HIGH_ARROW_BASE_COL = Color3.FromHexString('#ff7d3b');
const HIGH_ARROW_RIM_COL = Color3.FromHexString('#fff0b8');
const LOW_ARROW_BASE_COL = Color3.FromHexString('#5cd6ff');
const LOW_ARROW_RIM_COL = Color3.FromHexString('#ebfcff');
const STD_ARROW_BASE_COL = Color3.FromHexString('#ffbd33');
const STD_ARROW_RIM_COL = Color3.FromHexString('#fff6cc');
const CAMERA_FLOOR_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function safeHexToColor3(hex: string, fallback: Color3): Color3 {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return fallback.clone();
  }
  try {
    return Color3.FromHexString(hex.trim());
  } catch {
    return fallback.clone();
  }
}

export class WallaceCreekEngine {
  private canvas: HTMLCanvasElement;
  private engine: Engine;
  private scene: Scene;
  private camera: FreeCamera;
  private onHudUpdate: (snap: GameHudSnapshot) => void;
  private onGraphicsHealth?: (evt: GraphicsHealthEvent) => void;
  private readonly isMobile: boolean;

  // Lighting & post-processing
  private sunLight!: DirectionalLight;
  private hemiLight!: HemisphericLight;
  private shadowGen: CascadedShadowGenerator | null = null;
  private hdrTex: HDRCubeTexture | null = null;
  private hdrReadyPromise: Promise<void> = Promise.resolve();
  private skybox: Mesh | null = null;
  private skyDomeTex: RawTexture | null = null;
  private skyDomeMat: ShaderMaterial | null = null;
  private skyDriftRad = 0;
  private pipeline: DefaultRenderingPipeline | null = null;
  private ssaoPipeline: SSAO2RenderingPipeline | null = null;
  private pixelArtPostProcess: PostProcess | null = null;
  private sunFlareEmitter: PointLight | null = null;
  private sunCoronaMesh: Mesh | null = null;
  private sunCoronaMat: StandardMaterial | null = null;
  private lensFlareSystem: LensFlareSystem | null = null;
  private lensFlareTex: DynamicTexture | null = null;
  private lensRingTex: DynamicTexture | null = null;
  private lensStreakTex: DynamicTexture | null = null;
  private cloudMeshes: AbstractMesh[] = [];
  private softCloudShaderMat: ShaderMaterial | null = null;
  private greenTurfRig: ParametricGreenRig | null = null;
  private teeInnerTurfRig: ParametricGreenRig | null = null;
  private teeOuterTurfRig: ParametricGreenRig | null = null;
  private fringeTurfRig: RealisticFringeRig | null = null;
  private roughGrassRig: StylizedRoughGrassRig | null = null;
  private bankMatRig: StylizedBankRig | null = null;
  private bunkerSandRig: StylizedBunkerSandRig | null = null;
  private bunkerFringeRig: StylizedBunkerFringeRig | null = null;
  private seamBlender: CourseSeamBlendController | null = null;
  private greenTurf: GreenTurfSettings = { ...DEFAULT_GREEN_TURF };
  private teeInnerTurf: GreenTurfSettings = { ...DEFAULT_TEE_INNER_TURF };
  private teeOuterTurf: GreenTurfSettings = { ...DEFAULT_TEE_OUTER_TURF };
  private fringeTurf: FringeTurfSettings = { ...DEFAULT_FRINGE_TURF };
  private roughGrass: RoughGrassSettings = { ...DEFAULT_ROUGH_GRASS };
  private bankMaterial: BankMaterialSettings = { ...DEFAULT_BANK_MATERIAL };
  private bunkerSand: BunkerSandSettings = { ...DEFAULT_BUNKER_SAND };
  private bunkerFringe: BunkerFringeSettings = { ...DEFAULT_BUNKER_FRINGE };
  private playerAppearance: PlayerAppearanceSettings = { ...DEFAULT_PLAYER_APPEARANCE };
  private playerCustomizer: PlayerCustomizerRig | null = null;
  private materialInspector = new SceneMaterialInspector();
  private selectedMaterialId: string | null = null;
  private objectPickMode = false;
  private waterSplashPos: Vector3 | null = null;
  private lighting: LightingSettings = { ...TIME_OF_DAY_PRESETS[1].settings };
  private cameraSettings: CameraSettings = { ...DEFAULT_CAMERA_SETTINGS };
  private postProcess: PostProcessSettings = { ...DEFAULT_POST_PROCESS };

  // Hole & Course Geometry
  private currentHole: HoleDefinition = WALLACE_CREEK_COURSE[0];
  private holeRuntimes = new Map<number, HoleRuntimeData>();
  private holeDistancesByNumber: Record<number, number> = {};
  private sharedTeeSignMat: PBRMaterial | null = null;
  private pickableSurfaces: PickableSurfaceMesh[] = [];
  private treeMeshColliders: TreeMeshCollider[] = [];
  private glbTreeMinimapMarkers: MinimapTreeMarker[] = [];
  private occludableProps: OccludableProp[] = [];
  private cameraSolidBoxes: Array<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  }> = [];
  private teePos = new Vector3(0, 0, 0);
  private pinPos = new Vector3(-50, -11.4, -117);
  private greenPinBounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null = null;
  private holeDistanceM = 128;
  private minimapData: MinimapData | null = null;

  // Dynamic Scene Meshes
  private golfBallMesh: Mesh;
  private flagNode: TransformNode | AbstractMesh | null = null;
  private animatedFlagstick: AnimatedFlagstickRig | null = null;
  private pineForestScatter: PineForestScatterRig | null = null;
  private hazardStakesAndDropZone: HazardStakesAndDropZoneRig | null = null;
  private pendingWaterDropZone = false;
  private flagBasePos = Vector3.Zero();
  private golferPivot: TransformNode | null = null;
  private golferStanceOffsetLocal = new Vector3(-0.6, 0, 0.48);
  private mixamoAnim: AnimationGroup | null = null;
  private golferNaturalHitDirXZ = new Vector3(0, 0, -1);
  private currentBallGroundY = 0;
  private currentBallNormal = Vector3.Up();
  private currentGolferSec = MIXAMO_T_ADDRESS;
  private aimPreviewLines: LinesMesh | null = null;
  private landingRing: Mesh;
  private directionArrowRoot: TransformNode;
  private directionArrowMat!: PBRMaterial;
  private directionChevrons: Mesh[] = [];
  private ballCompassRing: Mesh | null = null;
  private compassHaloMat: StandardMaterial | null = null;
  private golferFootWorldPos = new Vector3();
  private compassBaseLocalXZ: Float32Array | null = null;
  private compassLivePositions: Float32Array | null = null;
  private compassHeightGrid = new Float32Array(49); // 7x7 local terrain height cache around golfer's feet
  private compassGridCenterX = Number.NaN;
  private compassGridCenterZ = Number.NaN;
  private compassGridBaseY = 0;
  private compassGridDirty = true;
  private compassLastYaw = Number.NaN;
  private compassLastScale = Number.NaN;
  private heightArrowRoot: TransformNode;
  private heightArrowPivot: TransformNode;
  private heightArrowMat!: PBRMaterial;
  private mainArrowMesh: Mesh | null = null;
  private glowArrowShaderMat: ShaderMaterial | null = null;
  private drawArrowShaderMat: ShaderMaterial | null = null;
  private fadeArrowShaderMat: ShaderMaterial | null = null;
  private drawArrowMesh: Mesh | null = null;
  private fadeArrowMesh: Mesh | null = null;
  private compassGlowTex: DynamicTexture | null = null;
  // Elastic wobble-settle animate-in / animate-out state for Compass, Main Arrow, Draw Arrow & Fade Arrow
  private compassAnimT = 0;
  private compassWobbleAge = 10;
  private compassWasOpen = false;
  private mainArrowAnimT = 0;
  private mainArrowWobbleAge = 10;
  private mainArrowWasOpen = false;
  private mainArrowBasePitchRad = 0;
  private mainArrowBaseRollRad = 0;
  private mainArrowBaseScaleX = 1;
  private mainArrowBaseScaleZ = 1;
  private drawArrowAnimT = 0;
  private drawArrowWobbleAge = 10;
  private drawArrowWasOpen = false;
  private fadeArrowAnimT = 0;
  private fadeArrowWobbleAge = 10;
  private fadeArrowWasOpen = false;
  private tracerMesh: Mesh | null = null;
  private tracerMat: StandardMaterial;
  private tracerPoints: Vector3[] = [];
  private greenGrid: GreenBreakGrid;
  private greenGridAutoShownThisShot = false;
  private turfImpactFx: TurfImpactFxSystem;
  private flyingGolfTee!: FlyingGolfTeeRig;
  private contactShadows!: ContactShadowSystem;
  private menuFlybyClouds!: MenuFlybyCloudsRig;
  private stylizedWater: StylizedWaterRig | null = null;
  private coastalSeaScenery: CoastalSeaSceneryRig | null = null;
  private distantBirdFlocks: DistantBirdFlocksRig | null = null;
  private waterLevelY = -16.65;
  private hasWaterPlane = false;
  private presetLoadingLabel: string | null = null;
  private holeLoading: HoleLoadingOverlay | null = null;
  private holeSwitchToken = 0;

  // Gameplay State
  private phase: GamePhase = 'loading';
  private loadProgress = 0;
  private loadMessage = 'Initializing Wallace Creek Engine...';
  private strokeNumber = 1;
  private clubIndex = 10; // Pitching Wedge default
  private shotShape: ShotShapeMode = 'standard';
  private swingStyle: SwingStyleMode = 'classic';
  private flowSwingStage: 'none' | 'backswing' | 'pause' | 'downswing' = 'none';
  private flowStageElapsed = 0;
  private flowBackswingPeakSec = MIXAMO_T_BACKSWING_MAX;
  private flowBackswingDurSec = 0.48;
  private flowDownswingDurSec = 0.24;
  private flowUseShortArc = false;
  private shotCurveMode: ShotCurveMode = 'straight';
  private shotCurveSelecting = false;
  private shotCurveSweep01 = 0;
  private shotCurveSweepDir = 1;
  private shotCurveLockedAmount = 0;
  private launchHeightDeltaDeg = 0; // -5° (Low Punch) .. 0° (Std) .. +6° (High Loft)
  private userBackspin01 = 0; // 0..1 extra backspin applied in-flight within 50m of green on >=100m shots!
  private backspinEligible = false;
  private backspinWindowActive = false;
  private aimDirXZ = new Vector3(0, 0, -1);
  private ballState: BallSimState = createIdleBallState(Vector3.Zero(), 'tee');
  private lastSafePos = Vector3.Zero();
  private lastSafeLie: SurfaceType = 'tee';
  private greenPitchMarkSpawned = false;
  private baseAdaptiveFovRad = 0.78;
  private greenOccasionZoomActive = false;
  private greenOccasionZoomBlend = 0;
  private windSpeedMs = 3.2;
  private windDirDeg = 135;

  // 3-Click Swing Meter State
  private meterPower01 = 0;
  private meterPowerDir = 1;
  private meterLockedPower01: number | null = null;
  private meterPointerU = ARC_SWEET_U;
  private meterAccuracyReturnSpeedU = 0.65;
  private meterAccuracyPos = 0; // -1..+1
  private meterLockedAccuracy: number | null = null;
  private swingAnimSec = MIXAMO_T_ADDRESS;
  private swingTargetFinishSec = MIXAMO_T_FINISH_MAX;
  private impactTriggered = false;
  private lastShotQuality: string | null = null;
  private settleTimer = 0;
  private banner: ShotResultBanner | null = null;
  private bannerTimer = 0;
  private flagPullHoldSec = 0;

  // Predicted shot landing (for minimap + aiming ring)
  private predictedLandingPos = Vector3.Zero();
  private predictedCarryM = 124;
  private cachedArrowSlopeKey = '';
  private cachedArrowMinDeg = 6;
  private cachedArrowRollRad = 0;
  private cachedArrowLiftY = 0;

  // Camera state
  private cameraMode: CameraMode = 'address';
  private mapInspectTarget: Vector3 | null = null;
  private mapInspectAltM = 62;
  private mapInspectTimer = 0;
  private mapInspectTip: MapInspectTip | null = null;
  private pullbackActive = false;
  private camPosCurrent = new Vector3(0, 6, 8);
  private camTargetCurrent = new Vector3(0, 0, -40);
  private lastNoClipCamPos = new Vector3(1e6, 1e6, 1e6);
  private lastNoClipHighClear = false;
  private flightCamDirXZ = new Vector3(0, 0, -1);
  private flyoverTime = 0;
  private flightElapsed = 0;
  private camYawUserOffset = 0;
  private ballGridVisible = true;
  private isDragging = false;
  private isTouchDrag = false;
  private activePointerId: number | null = null;
  private dragLastX = 0;
  private dragLastY = 0;
  private pendingAimDeltaDeg = 0;
  private pendingHeightDeltaDeg = 0;
  private lastPreviewSimMs = 0;
  private previewDirty = false;
  private elapsedTotal = 0;
  private lastHudPushMs = 0;
  private smoothedFps = 60;
  private scratchRay = new Ray(Vector3.Zero(), new Vector3(0, -1, 0), 140);
  private scratchTreeRay = new Ray(Vector3.Zero(), new Vector3(0, -1, 0), 10);
  private scratchObsRay = new Ray(Vector3.Zero(), new Vector3(0, 0, 1), 20);
  private scratchWindVecXZ = new Vector3();
  private cachedWindSpeedMs = Number.NaN;
  private cachedWindDirDeg = Number.NaN;
  private lastSpringFocus = new Vector3(Number.NaN, Number.NaN, Number.NaN);
  private lastSpringDesired = new Vector3(Number.NaN, Number.NaN, Number.NaN);
  private lastSpringOutY = Number.NaN;
  private lastObsCamPos = new Vector3(Number.NaN, Number.NaN, Number.NaN);
  private lastObsFocusPos = new Vector3(Number.NaN, Number.NaN, Number.NaN);
  private obsFadeSettled = false;
  private cachedAutoFogColor = Color3.FromHexString('#c2d8ea');
  private bootTimerId: number | null = null;
  private hdriLoadToken = 0;
  private hdriAbortController: AbortController | null = null;
  private hdriTimeoutId: number | null = null;
  private pageHidden = false;
  private windowFocused = true;
  private unfocusedSinceMs = 0;
  private forceSingleFrame = false;
  private tabPaused = false;
  private readonly instanceId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  private gpuLockChannel: BroadcastChannel | null = null;
  private contextLost = false;
  private contextLostObserver: Observer<AbstractEngine> | null = null;
  private contextRestoredObserver: Observer<AbstractEngine> | null = null;
  private consecutiveRenderErrors = 0;
  private renderHalted = false;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (snap: GameHudSnapshot) => void,
    onGraphicsHealth?: (evt: GraphicsHealthEvent) => void,
  ) {
    // Use fast self-hosted Meshopt WASM decoder (25KB local, zero CDN latency) for compressed course GLBs!
    MeshoptCompression.Configuration.decoder.url = '/assets/decoders/meshopt_decoder.js';
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;
    this.onGraphicsHealth = onGraphicsHealth;
    this.isMobile =
      (typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches ||
          /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent))) ??
      false;

    try {
      this.engine = new Engine(canvas, !this.isMobile, {
        preserveDrawingBuffer: false,
        stencil: true,
        antialias: !this.isMobile,
        powerPreference: 'high-performance',
        doNotHandleContextLost: false,
      });
    } catch (primaryErr) {
      console.warn('[WallaceCreekEngine] High-perf WebGL init failed, retrying safe fallback:', primaryErr);
      this.engine = new Engine(canvas, false, {
        preserveDrawingBuffer: false,
        stencil: true,
        antialias: false,
        powerPreference: 'default',
        doNotHandleContextLost: false,
      });
    }
    // Smart adaptive DPR: crisp 1.0x on mobile & >=1440px desktop prevents GPU VRAM/fillrate spikes!
    const dprCap = this.isMobile ? 1.0 : window.innerWidth >= 1440 ? 1.0 : 1.15;
    this.engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, dprCap));

    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.45, 0.72, 0.96, 1.0);
    this.scene.ambientColor = new Color3(0.25, 0.28, 0.34);
    this.scene.skipPointerMovePicking = true;
    this.scene.pointerMovePredicate = () => false;
    this.scene.autoClear = false;
    this.scene.autoClearDepthAndStencil = true;
    // Fog starts OFF by default (user can enable & tune inside Dev Zone Post-Processing!)
    this.scene.fogMode = Scene.FOGMODE_NONE;
    this.scene.fogColor = Color3.FromHexString('#8bd3fa');
    this.scene.fogDensity = this.postProcess.fogDensity;

    this.camera = new FreeCamera('mainCam', new Vector3(0, 5, 10), this.scene);
    // Optimal 24-bit depth buffer range (minZ = 0.5 gives >4x depth precision at the green hill & banks -> zero water Z-flashing!)
    this.camera.minZ = 0.5;
    this.camera.maxZ = 1900;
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
    if (this.shadowGen) {
      this.shadowGen.addShadowCaster(this.golfBallMesh, false);
    }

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

    // === AAA 3D SCULPTED CARTOON DIRECTION & HEIGHT ARROWS (TRUE 3D BEVELED + CASTS SHADOWS!) ===
    this.directionArrowRoot = new TransformNode('directionArrowRoot', this.scene);
    this.heightArrowRoot = new TransformNode('heightArrowRoot', this.scene);
    this.heightArrowPivot = new TransformNode('heightArrowPivot', this.scene);
    this.heightArrowPivot.parent = this.heightArrowRoot;
    this.buildAaaAimAndHeightArrows();

    // Warm luminous golden-cream glowing arcade shot tracer matching reference!
    this.tracerMat = new StandardMaterial('shotTracerMat', this.scene);
    this.tracerMat.emissiveColor = Color3.FromHexString('#ffe07a');
    this.tracerMat.diffuseColor = Color3.FromHexString('#fff4c4');
    this.tracerMat.disableLighting = true;
    this.tracerMat.backFaceCulling = false;
    this.tracerMat.alpha = 0.88;

    this.greenGrid = new GreenBreakGrid(this.scene);
    this.turfImpactFx = new TurfImpactFxSystem(this.scene);
    this.flyingGolfTee = createFlyingGolfTee(this.scene);
    this.contactShadows = new ContactShadowSystem(this.scene);
    this.menuFlybyClouds = createMenuFlybyClouds(this.scene);

    this.bindInputEvents();

    this.pageHidden = typeof document !== 'undefined' ? document.hidden : false;
    this.windowFocused = typeof document !== 'undefined' ? document.hasFocus() : true;
    this.unfocusedSinceMs = this.windowFocused ? 0 : performance.now();
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('focus', this.onWindowFocus);
    this.canvas.addEventListener('webglcontextlost', this.handleCanvasContextLost);

    // Cross-tab GPU lock: if the game is opened in multiple tabs of the same browser,
    // automatically pause the older tab's WebGL render loop so two contexts never fight for VRAM/GPU!
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel('wallace-creek-gpu-lock');
        ch.onmessage = (ev: MessageEvent<{ type?: string; instanceId?: string }>) => {
          if (this.disposed) return;
          if (ev.data?.type === 'claim' && ev.data.instanceId && ev.data.instanceId !== this.instanceId) {
            if (!this.tabPaused) {
              this.tabPaused = true;
              golfAudio.suspend();
              this.onGraphicsHealth?.({
                type: 'tab_paused',
                message: 'Paused automatically because Wallace Creek is active in another tab. Click below to resume here.',
              });
            }
          }
        };
        this.gpuLockChannel = ch;
        if (!this.pageHidden && this.windowFocused) {
          ch.postMessage({ type: 'claim', instanceId: this.instanceId });
        }
      } catch {
        this.gpuLockChannel = null;
      }
    }
    // Sync with Babylon Engine's own context-loss/restore observables so rendering NEVER resumes
    // before Babylon finishes rebuilding WebGL buffers, VAOs, shaders & render targets!
    this.contextLostObserver = this.engine.onContextLostObservable.add(() => {
      this.onEngineContextLost();
    });
    this.contextRestoredObserver = this.engine.onContextRestoredObservable.add(() => {
      this.onEngineContextRestored();
    });

    this.engine.runRenderLoop(() => {
      if (this.disposed || this.pageHidden || this.tabPaused || this.contextLost || this.renderHalted) return;
      // Guard against 0x0 minimized/collapsed canvas causing GL_INVALID_VALUE / incomplete FBO crashes
      if (this.canvas.clientWidth === 0 || this.canvas.clientHeight === 0) return;

      const nowMs = performance.now();
      // Auto-sleep GPU when this browser window is unfocused (e.g., working in Antigravity while localhost
      // is visible in Chrome or vice versa). Keeps full 100+ FPS while actively focused or during ball flight!
      if (!this.windowFocused && !this.forceSingleFrame) {
        const activeMotion =
          this.phase === 'loading' ||
          this.phase === 'flight' ||
          this.phase === 'backswing' ||
          this.phase === 'accuracy';
        if (!activeMotion && this.unfocusedSinceMs > 0 && nowMs - this.unfocusedSinceMs > 1200) {
          return;
        }
      }
      this.forceSingleFrame = false;

      try {
        const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
        this.tick(dt);
        this.scene.render();
        this.consecutiveRenderErrors = 0;
      } catch (err) {
        this.consecutiveRenderErrors++;
        console.error('[WallaceCreekEngine] Render frame error:', err);
        if (this.consecutiveRenderErrors >= 8) {
          this.renderHalted = true;
          this.engine.stopRenderLoop();
          this.onGraphicsHealth?.({
            type: 'fatal',
            message: err instanceof Error ? err.message : 'Repeated 3D render error — paused to prevent crash.',
          });
        }
      }
    });

    window.addEventListener('resize', this.handleResize);
    // Defer heavy GLB + HDRI network/GPU startup by 1 tick so React StrictMode's instant unmount
    // cancels cleanly before launching a duplicate WebGL load & shader compile!
    this.bootTimerId = window.setTimeout(() => {
      this.bootTimerId = null;
      if (this.disposed) return;
      this.loadHdriPreset(this.lighting.hdriPreset);
      void this.loadHole(WALLACE_CREEK_COURSE[0]);
    }, 0);
  }

  private yieldToBrowser(): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, 0));
  }

  /** Bounded scene readiness wait so a stalled texture or context reset can NEVER freeze the loader forever. */
  private waitSceneReadyWithTimeout(timeoutMs = 12000): Promise<void> {
    return new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(done, timeoutMs);
      void this.scene
        .whenReadyAsync(true)
        .then(done)
        .catch(done);
    });
  }

  private handleVisibilityChange = () => {
    this.pageHidden = document.hidden;
    if (this.pageHidden) {
      this.windowFocused = false;
      this.unfocusedSinceMs = performance.now();
      golfAudio.suspend();
    } else {
      this.windowFocused = document.hasFocus();
      this.unfocusedSinceMs = this.windowFocused ? 0 : performance.now();
      this.forceSingleFrame = true;
      if (!this.tabPaused) {
        golfAudio.resume();
      }
    }
  };

  private onWindowFocus = () => {
    this.windowFocused = true;
    this.unfocusedSinceMs = 0;
    this.forceSingleFrame = true;
    if (!this.tabPaused && !this.pageHidden) {
      try {
        this.gpuLockChannel?.postMessage({ type: 'claim', instanceId: this.instanceId });
      } catch {
        // ignore BroadcastChannel errors
      }
      golfAudio.resume();
    }
  };

  /** Reclaims the cross-tab WebGL GPU lock when user chooses to resume in this tab. */
  public resumeInThisTab(): void {
    if (this.disposed) return;
    this.tabPaused = false;
    this.windowFocused = true;
    this.unfocusedSinceMs = 0;
    this.forceSingleFrame = true;
    try {
      this.gpuLockChannel?.postMessage({ type: 'claim', instanceId: this.instanceId });
    } catch {
      // ignore
    }
    if (!this.pageHidden) {
      golfAudio.resume();
    }
    this.onGraphicsHealth?.({
      type: 'context_restored',
      message: 'Resumed 3D engine in this tab.',
    });
  }

  private handleCanvasContextLost = (e: Event) => {
    e.preventDefault();
    this.onEngineContextLost();
  };

  private onEngineContextLost(): void {
    if (this.contextLost) return;
    this.contextLost = true;
    golfAudio.suspend();
    console.warn('[WallaceCreekEngine] WebGL context lost — pausing render loop safely.');
    this.onGraphicsHealth?.({
      type: 'context_lost',
      message: 'Graphics driver reset or lost WebGL context. Waiting to restore...',
    });
  }

  private onEngineContextRestored(): void {
    if (this.disposed) return;
    this.contextLost = false;
    this.consecutiveRenderErrors = 0;
    try {
      if (this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0) {
        this.engine.resize();
      }
      // Re-upload CPU-backed DynamicTextures so compass & solar flares never turn black after a GPU reset
      this.compassGlowTex?.update();
      this.lensFlareTex?.update();
      this.lensRingTex?.update();
      this.lensStreakTex?.update();
    } catch {
      // ignore non-critical texture re-upload warnings
    }
    if (!this.pageHidden) golfAudio.resume();
    console.info('[WallaceCreekEngine] WebGL context restored.');
    this.onGraphicsHealth?.({
      type: 'context_restored',
      message: 'Graphics context restored.',
    });
  }

  private handleResize = () => {
    if (this.disposed || this.contextLost) return;
    if (this.canvas.clientWidth === 0 || this.canvas.clientHeight === 0) return;
    this.engine.resize();
    this.updateAdaptiveCameraFov();
    this.forceSingleFrame = true;
  };

  private isUsingMobileCameraProfile(): boolean {
    if (this.cameraSettings.previewMobileCamOnDesktop) return true;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return this.isMobile || (h <= 520 && w > h) || w < 768;
  }

  /**
   * Adapts vertical FOV smoothly for mobile portrait, tablet, and widescreen monitors so the
   * golfer, valley, creek, and green always frame dramatically without clipping!
   */
  private updateAdaptiveCameraFov(): void {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const aspect = w / h;
    const activeFovDeg = this.isUsingMobileCameraProfile()
      ? this.cameraSettings.mobileFovDeg
      : this.cameraSettings.fovDeg;
    const baseRad = (Math.max(32, Math.min(74, activeFovDeg)) * Math.PI) / 180;
    let computedFov = baseRad;
    if (aspect < 0.72) {
      computedFov = Math.min(1.25, baseRad + 0.24);
    } else if (aspect < 1.0) {
      const t = (aspect - 0.72) / 0.28;
      computedFov = baseRad + (1 - t) * 0.2;
    } else if (aspect < 1.35) {
      computedFov = baseRad + 0.06;
    }
    this.baseAdaptiveFovRad = computedFov;
    const occ = this.greenOccasionZoomBlend;
    const occEase = occ * occ * (3 - 2 * occ);
    this.camera.fov = computedFov * (1 - 0.15 * occEase);
  }

  private setupLightingAndPostFX(): void {
    // Sun-linked directional light + tight high-resolution Cascaded Shadows (crisp grounded shadows at 100 FPS!)
    this.sunLight = new DirectionalLight('sunLight', new Vector3(-0.08, -0.58, 0.81).normalize(), this.scene);
    this.sunLight.diffuse = new Color3(1.0, 0.97, 0.9);
    this.sunLight.specular = new Color3(1.0, 0.96, 0.88);
    this.sunLight.intensity = this.lighting.sunIntensity;
    this.sunLight.shadowMinZ = 0.5;
    this.sunLight.shadowMaxZ = 220;

    this.hemiLight = new HemisphericLight('skyFill', new Vector3(0, 1, 0), this.scene);
    this.hemiLight.diffuse = new Color3(0.76, 0.89, 1.0);
    this.hemiLight.groundColor = new Color3(0.24, 0.3, 0.14);
    this.hemiLight.intensity = 0.28;

    try {
      // AAA Contact-Focused Cascaded PCF Shadows:
      // Stabilized world-locked cascades (autoCalcDepthBounds = false eliminates any shadow cascade flashing
      // AND saves a full-screen GPU min/max depth reduction pass every frame for higher 100+ FPS!).
      // Adaptive Cascaded PCF Shadows: prevents VRAM/TDR spikes on integrated & mobile GPUs while keeping crisp contact shadows!
      const maxTex = this.engine.getCaps().maxTextureSize || 8192;
      const shadowMapSize = this.isMobile ? 768 : maxTex >= 16384 ? 1536 : 1024;
      const shadowCascades = this.isMobile ? 2 : maxTex >= 16384 ? 3 : 2;
      const csm = new CascadedShadowGenerator(shadowMapSize, this.sunLight);
      csm.numCascades = shadowCascades;
      csm.shadowMaxZ = this.isMobile ? 95 : 155;
      csm.lambda = this.isMobile ? 0.65 : 0.72;
      csm.cascadeBlendPercentage = this.isMobile ? 0.08 : 0.14;
      csm.stabilizeCascades = true;
      csm.autoCalcDepthBounds = false;
      csm.depthClamp = true;
      csm.bias = 0.0007;
      csm.normalBias = 0.014;
      csm.darkness = 0.18;
      csm.usePercentageCloserFiltering = !this.isMobile;
      // Mobile skips multi-tap PCF & offscreen HDR pipeline for locked 60 FPS + instant touch reaction!
      csm.filteringQuality = this.isMobile ? ShadowGenerator.QUALITY_LOW : ShadowGenerator.QUALITY_MEDIUM;
      this.shadowGen = csm;
    } catch {
      this.shadowGen = null;
    }

    // HDRI dome + IBL loading is kicked off right after mount via bootTimerId (prevents duplicate StrictMode GPU loads!)

    // SSAO2 starts OFF by default so desktop & mobile stay locked at 100+ FPS (zero extra G-buffer pass!),
    // while our 1-draw-call GPU ContactShadowSystem + tight Cascade-0 CSM deliver crisp grounded contact shadows at 0.05ms!
    // Users can enable live SSAO2 anytime inside Dev Zone -> FX!

    // Warm, balanced neutral PBR tone mapping matching the sunlit alpine reference!
    // On mobile phones, apply imageProcessing DIRECTLY on the main swapchain (zero offscreen Float16 HDR render target
    // -> 2x faster mobile GPU & ultra-low touch latency for the 3-click swing mechanic!).
    if (this.isMobile) {
      const ipc = this.scene.imageProcessingConfiguration;
      ipc.isEnabled = true;
      ipc.toneMappingEnabled = true;
      ipc.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
      ipc.exposure = this.lighting.exposure;
      ipc.contrast = 1.08;
      ipc.colorCurvesEnabled = true;
      if (ipc.colorCurves) {
        ipc.colorCurves.globalSaturation = 2;
      }
      this.pipeline = null;
    } else {
      try {
        const pipe = new DefaultRenderingPipeline('wallacePipe', true, this.scene, [this.camera]);
        pipe.fxaaEnabled = true;
        pipe.imageProcessingEnabled = true;
        pipe.imageProcessing.toneMappingEnabled = true;
        pipe.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
        pipe.imageProcessing.exposure = this.lighting.exposure;
        pipe.imageProcessing.contrast = 1.08;
        pipe.imageProcessing.colorCurvesEnabled = true;
        if (pipe.imageProcessing.colorCurves) {
          pipe.imageProcessing.colorCurves.globalSaturation = 2;
        }
        // All post-processing effects start OFF by default — controllable live in Dev Zone!
        pipe.bloomEnabled = false;
        pipe.bloomThreshold = this.postProcess.bloomThreshold;
        pipe.bloomWeight = this.postProcess.bloomWeight;
        pipe.bloomKernel = 48;
        pipe.bloomScale = 0.5;
        pipe.chromaticAberrationEnabled = false;
        pipe.grainEnabled = false;
        pipe.sharpenEnabled = false;
        pipe.imageProcessing.vignetteEnabled = false;
        this.pipeline = pipe;
      } catch {
        this.pipeline = null;
      }
    }

    this.setupSunLensFlare();
    this.applyLightingSettings();
    this.applyPostProcessSettings();
  }

  /**
   * Builds a procedural Babylon LensFlareSystem + Solar Corona Disc linked to the live Sun direction
   * (OFF by default, synced in real time with Fog & Bloom!).
   */
  private setupSunLensFlare(): void {
    try {
      const emitter = new PointLight('sunFlareAnchor', new Vector3(0, 200, -400), this.scene);
      emitter.intensity = 0;
      emitter.setEnabled(false);
      this.sunFlareEmitter = emitter;

      // Procedural soft radiant solar glow texture
      const glowTex = new DynamicTexture('lensGlowTex', 256, this.scene, true);
      const gCtx = glowTex.getContext();
      const grad = gCtx.createRadialGradient(128, 128, 2, 128, 128, 124);
      grad.addColorStop(0, 'rgba(255,255,248,1)');
      grad.addColorStop(0.14, 'rgba(255,244,205,0.92)');
      grad.addColorStop(0.42, 'rgba(255,212,135,0.34)');
      grad.addColorStop(1, 'rgba(255,180,90,0)');
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, 256, 256);
      glowTex.hasAlpha = true;
      glowTex.update();
      this.lensFlareTex = glowTex;

      // Procedural cinematic rainbow optical bokeh ring
      const ringTex = new DynamicTexture('lensRingTex', 256, this.scene, true);
      const rCtx = ringTex.getContext();
      const rGrad = rCtx.createRadialGradient(128, 128, 68, 128, 128, 122);
      rGrad.addColorStop(0, 'rgba(140,220,255,0)');
      rGrad.addColorStop(0.5, 'rgba(130,220,255,0.34)');
      rGrad.addColorStop(0.78, 'rgba(255,215,150,0.44)');
      rGrad.addColorStop(1, 'rgba(255,180,140,0)');
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(0, 0, 256, 256);
      ringTex.hasAlpha = true;
      ringTex.update();
      this.lensRingTex = ringTex;

      // Procedural warm golden anamorphic horizontal streak
      const streakTex = new DynamicTexture('lensStreakTex', 256, this.scene, true);
      const sCtx = streakTex.getContext();
      const sGrad = sCtx.createRadialGradient(128, 128, 2, 128, 128, 124);
      sGrad.addColorStop(0, 'rgba(255,250,220,0.95)');
      sGrad.addColorStop(0.35, 'rgba(255,220,145,0.48)');
      sGrad.addColorStop(1, 'rgba(255,185,95,0)');
      sCtx.save();
      sCtx.translate(128, 128);
      sCtx.scale(1.0, 0.14);
      sCtx.translate(-128, -128);
      sCtx.fillStyle = sGrad;
      sCtx.fillRect(0, 0, 256, 256);
      sCtx.restore();
      streakTex.hasAlpha = true;
      streakTex.update();
      this.lensStreakTex = streakTex;

      // Additive atmospheric solar corona disc in the sky (naturally triggers Bloom + softens smoothly in Fog!)
      const corona = MeshBuilder.CreatePlane('sunSolarCorona', { size: 115 }, this.scene);
      corona.billboardMode = Mesh.BILLBOARDMODE_ALL;
      corona.isPickable = false;
      corona.applyFog = false;
      corona.renderingGroupId = 0;
      const coronaMat = new StandardMaterial('sunSolarCoronaMat', this.scene);
      coronaMat.emissiveTexture = glowTex;
      coronaMat.opacityTexture = glowTex;
      coronaMat.diffuseColor = Color3.Black();
      coronaMat.specularColor = Color3.Black();
      coronaMat.disableLighting = true;
      coronaMat.alphaMode = Engine.ALPHA_ADD;
      coronaMat.disableDepthWrite = true;
      coronaMat.backFaceCulling = false;
      corona.material = coronaMat;
      corona.setEnabled(false);
      this.sunCoronaMesh = corona;
      this.sunCoronaMat = coronaMat;

      const lfs = new LensFlareSystem('wallaceSunLensFlare', emitter, this.scene);
      lfs.isEnabled = false;
      lfs.borderLimit = 0.25;
      // Only solid opaque terrain/trees/mountains occlude the sun — NEVER sky dome, clouds, UI arrows, or grids!
      lfs.meshesSelectionPredicate = (m) => {
        if (!m.isVisible || !m.isEnabled() || m.visibility < 0.5) return false;
        if (m === this.skybox || m === this.sunCoronaMesh) return false;
        const n = m.name.toLowerCase();
        if (
          n.includes('sky') ||
          n.includes('cloud') ||
          n.includes('aaa') ||
          n.includes('tracer') ||
          n.includes('grid') ||
          n.includes('ring') ||
          n.includes('corona')
        ) {
          return false;
        }
        return true;
      };

      const f1 = new LensFlare(0.42, 0.0, new Color3(1.0, 0.97, 0.88), '', lfs);
      f1.texture = glowTex;
      const fStreak = new LensFlare(0.62, 0.0, new Color3(1.0, 0.9, 0.72), '', lfs);
      fStreak.texture = streakTex;
      const f2 = new LensFlare(0.22, 0.34, new Color3(1.0, 0.86, 0.58), '', lfs);
      f2.texture = glowTex;
      const f3 = new LensFlare(0.32, 0.62, new Color3(0.68, 0.9, 1.0), '', lfs);
      f3.texture = ringTex;
      const f4 = new LensFlare(0.15, 0.98, new Color3(1.0, 0.76, 0.56), '', lfs);
      f4.texture = glowTex;
      const f5 = new LensFlare(0.24, 1.32, new Color3(0.78, 0.96, 1.0), '', lfs);
      f5.texture = ringTex;
      this.lensFlareSystem = lfs;
    } catch {
      this.lensFlareSystem = null;
    }
  }

  public updatePostProcess(partial: Partial<PostProcessSettings>): void {
    this.postProcess = { ...this.postProcess, ...partial };
    this.applyPostProcessSettings();
    this.pushHudSnapshot(true);
  }

  private getSeamPaletteHex() {
    const midHex = (hexA: string, hexB: string, t = 0.5): string => {
      const a = safeHexToColor3(hexA, Color3.White());
      const b = safeHexToColor3(hexB, Color3.White());
      return Color3.Lerp(a, b, t).toHexString();
    };
    return {
      green: midHex(this.greenTurf.lightHex, this.greenTurf.darkHex, 0.45),
      fringe: this.fringeTurf.tintHex,
      rough: midHex(this.roughGrass.tipHex, this.roughGrass.baseHex, 0.42),
      bank: midHex(this.bankMaterial.topHex, this.bankMaterial.deepHex, 0.35),
      bunker: midHex(this.bunkerSand.lightHex, this.bunkerSand.shadowHex, 0.4),
      bunker_fringe: midHex(this.bunkerFringe.tipHex, this.bunkerFringe.baseHex, 0.42),
      tee_outer: midHex(this.teeOuterTurf.lightHex, this.teeOuterTurf.darkHex, 0.45),
    };
  }

  private syncSeamBlenderPalette(): void {
    this.seamBlender?.updatePalette(this.getSeamPaletteHex());
  }

  public updateGreenTurf(partial: Partial<GreenTurfSettings>): void {
    this.greenTurf = { ...this.greenTurf, ...partial };
    this.greenTurfRig?.update(this.greenTurf);
    this.syncSeamBlenderPalette();
    this.pushHudSnapshot(true);
  }

  public updateTeeInnerTurf(partial: Partial<GreenTurfSettings>): void {
    this.teeInnerTurf = { ...this.teeInnerTurf, ...partial };
    this.teeInnerTurfRig?.update(this.teeInnerTurf);
    this.pushHudSnapshot(true);
  }

  public updateTeeOuterTurf(partial: Partial<GreenTurfSettings>): void {
    this.teeOuterTurf = { ...this.teeOuterTurf, ...partial };
    this.teeOuterTurfRig?.update(this.teeOuterTurf);
    this.syncSeamBlenderPalette();
    this.pushHudSnapshot(true);
  }

  public updateFringeTurf(partial: Partial<FringeTurfSettings>): void {
    this.fringeTurf = { ...this.fringeTurf, ...partial };
    this.fringeTurfRig?.update(this.fringeTurf);
    this.syncSeamBlenderPalette();
    this.pushHudSnapshot(true);
  }

  public updateRoughGrass(partial: Partial<RoughGrassSettings>): void {
    this.roughGrass = { ...this.roughGrass, ...partial };
    this.roughGrassRig?.update(this.roughGrass);
    this.syncSeamBlenderPalette();
    this.pushHudSnapshot(true);
  }

  public updateBankMaterial(partial: Partial<BankMaterialSettings>): void {
    this.bankMaterial = { ...this.bankMaterial, ...partial };
    this.bankMatRig?.update(this.bankMaterial);
    this.syncSeamBlenderPalette();
    this.pushHudSnapshot(true);
  }

  public updateBunkerSand(partial: Partial<BunkerSandSettings>): void {
    this.bunkerSand = { ...this.bunkerSand, ...partial };
    this.bunkerSandRig?.update(this.bunkerSand);
    this.syncSeamBlenderPalette();
    this.pushHudSnapshot(true);
  }

  public updateBunkerFringe(partial: Partial<BunkerFringeSettings>): void {
    this.bunkerFringe = { ...this.bunkerFringe, ...partial };
    this.bunkerFringeRig?.update(this.bunkerFringe);
    this.syncSeamBlenderPalette();
    this.pushHudSnapshot(true);
  }

  public updatePlayerAppearance(partial: Partial<PlayerAppearanceSettings>): void {
    this.playerAppearance = { ...this.playerAppearance, ...partial };
    this.playerCustomizer?.update(this.playerAppearance);
    this.pushHudSnapshot(true);
  }

  public updateCameraSettings(partial: Partial<CameraSettings>): void {
    this.cameraSettings = { ...this.cameraSettings, ...partial };
    this.updateAdaptiveCameraFov();
    this.pushHudSnapshot(true);
  }

  public setObjectPickMode(enabled: boolean): void {
    this.objectPickMode = enabled;
    this.pushHudSnapshot(true);
  }

  public selectSceneMaterial(id: string | null): void {
    this.selectedMaterialId = id;
    this.materialInspector.setHighlightOutline(id);
    this.pushHudSnapshot(true);
  }

  public updateSceneMaterial(id: string, partial: Partial<EditableMaterialParams>): void {
    this.materialInspector.updateMaterial(id, partial);
    this.pushHudSnapshot(true);
  }

  public resetSceneMaterial(id: string): void {
    this.materialInspector.resetMaterial(id);
    this.pushHudSnapshot(true);
  }

  public exportDevSettingsJson(): string {
    return this.materialInspector.exportModifiedJson({
      lighting: this.lighting,
      cameraSettings: this.cameraSettings,
      greenTurf: this.greenTurf,
      teeInnerTurf: this.teeInnerTurf,
      teeOuterTurf: this.teeOuterTurf,
      fringeTurf: this.fringeTurf,
      roughGrass: this.roughGrass,
      bankMaterial: this.bankMaterial,
      bunkerSand: this.bunkerSand,
      bunkerFringe: this.bunkerFringe,
      playerAppearance: this.playerAppearance,
    });
  }

  public toggleGreenInspect(): void {
    if (this.phase === 'menu' || this.phase === 'loading') return;
    if (this.cameraMode === 'green_inspect') {
      this.cameraMode = this.ballState.surface === 'green' ? 'putting' : 'address';
      golfAudio.playCameraZoom('in');
    } else {
      this.cameraMode = 'green_inspect';
      golfAudio.playCameraZoom('sweep');
    }
    this.pushHudSnapshot(true);
  }

  private computeAutoFogColor(): Color3 {
    const presetCfg = TIME_OF_DAY_PRESETS.find((p) => p.id === this.lighting.hdriPreset);
    const lowSunT = Math.max(0, Math.min(1, 1 - (this.lighting.sunElevationDeg - 7) / 26));
    // Soft atmospheric alpine mist colors harmonized with each HDRI horizon (never harsh neon cyan!)
    const basePresetMist =
      presetCfg?.id === 'morning'
        ? MORNING_MIST_COL
        : presetCfg?.id === 'golden'
          ? GOLDEN_MIST_COL
          : presetCfg?.id === 'sunset'
            ? SUNSET_MIST_COL
            : MIDDAY_MIST_COL;
    const lowTarget = this.lighting.timeOfDayHour < 11 ? MORNING_MIST_COL : SUNSET_MIST_COL;
    Color3.LerpToRef(basePresetMist, lowTarget, lowSunT * 0.55, this.cachedAutoFogColor);
    return this.cachedAutoFogColor;
  }

  private applyPostProcessSettings(): void {
    const pp = this.postProcess;
    const fogColor = pp.fogUseAutoColor
      ? this.computeAutoFogColor()
      : safeHexToColor3(pp.fogTintHex, this.computeAutoFogColor());
    const activeFogDensity = pp.fogEnabled ? pp.fogDensity : 0;

    // 1. Atmospheric Alpine Fog (synced across Terrain, Clouds, Stylized Water, AND 2K Sky Dome horizon!)
    this.scene.fogColor = fogColor;
    this.scene.fogMode = pp.fogEnabled ? Scene.FOGMODE_EXP2 : Scene.FOGMODE_NONE;
    this.scene.fogDensity = activeFogDensity;

    for (const c of this.cloudMeshes) {
      c.applyFog = pp.fogEnabled;
      if (c.material && 'fogEnabled' in c.material) {
        (c.material as StandardMaterial).fogEnabled = pp.fogEnabled;
      }
    }

    if (this.skyDomeMat) {
      this.skyDomeMat.setColor3('uFogColor', fogColor);
      this.skyDomeMat.setFloat('uFogStrength', pp.fogEnabled ? Math.min(1, pp.fogDensity / 0.0085) : 0);
    }

    // 2. Babylon DefaultRenderingPipeline FX (with Fog + Bloom atmospheric scatter harmony!)
    if (this.pipeline) {
      // Gentle atmospheric light scatter boost when BOTH Fog and Bloom are active!
      const fogBloomScatter = pp.fogEnabled ? Math.min(0.28, pp.fogDensity * 22) : 0;
      this.pipeline.bloomEnabled = pp.bloomEnabled;
      this.pipeline.bloomWeight = pp.bloomWeight + fogBloomScatter;
      this.pipeline.bloomThreshold = Math.max(0.08, pp.bloomThreshold - fogBloomScatter * 0.25);
      this.pipeline.bloomKernel = Math.round(pp.bloomKernel);
      this.pipeline.bloomScale = 0.55;

      this.pipeline.chromaticAberrationEnabled = pp.chromaticEnabled;
      if (this.pipeline.chromaticAberration) {
        this.pipeline.chromaticAberration.aberrationAmount = pp.chromaticAmount;
        this.pipeline.chromaticAberration.radialIntensity = 1.0;
      }

      this.pipeline.grainEnabled = pp.grainEnabled;
      if (this.pipeline.grain) {
        this.pipeline.grain.intensity = pp.grainIntensity;
        this.pipeline.grain.animated = true;
      }

      this.pipeline.sharpenEnabled = pp.sharpenEnabled;
      if (this.pipeline.sharpen) {
        this.pipeline.sharpen.edgeAmount = pp.sharpenAmount;
        this.pipeline.sharpen.colorAmount = 1.0;
      }

      if (this.pipeline.imageProcessing) {
        this.pipeline.imageProcessing.vignetteEnabled = pp.vignetteEnabled;
        this.pipeline.imageProcessing.vignetteWeight = pp.vignetteWeight;
        this.pipeline.imageProcessing.vignetteStretch = 0.45;
        this.pipeline.imageProcessing.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
        this.pipeline.imageProcessing.vignetteColor = new Color4(0.03, 0.06, 0.14, 1.0);
      }
    }

    // 3. Sun Lens Flare + Solar Corona (physically harmonized with Fog density & Sun hue!)
    const fogFlareAtten = pp.fogEnabled ? 1 / (1 + pp.fogDensity * 85) : 1.0;
    if (this.sunCoronaMesh && this.sunCoronaMat) {
      this.sunCoronaMesh.setEnabled(pp.lensFlareEnabled);
      const coronaScale = (0.75 + pp.lensFlareIntensity * 0.65) * (pp.fogEnabled ? 1.28 : 1.0);
      this.sunCoronaMesh.scaling.setAll(coronaScale);
      this.sunCoronaMat.alpha = Math.min(1.0, 0.62 * pp.lensFlareIntensity * (0.45 + 0.55 * fogFlareAtten));
      this.sunCoronaMat.emissiveColor.copyFrom(this.sunLight.diffuse);
    }

    if (this.lensFlareSystem && this.sunFlareEmitter) {
      this.sunFlareEmitter.setEnabled(pp.lensFlareEnabled);
      this.lensFlareSystem.isEnabled = pp.lensFlareEnabled;
      const flares = this.lensFlareSystem.lensFlares;
      const baseSizes = [0.42, 0.62, 0.22, 0.32, 0.15, 0.24];
      for (let i = 0; i < flares.length; i++) {
        const isCore = i <= 1;
        const atten = isCore ? 0.55 + 0.45 * fogFlareAtten : fogFlareAtten;
        flares[i].size = (baseSizes[i] ?? 0.18) * pp.lensFlareIntensity * atten;
      }
    }

    // 4. Optional Real-Time SSAO2 Ambient Occlusion (OFF by default for constant 100+ FPS!)
    this.syncSsaoPostProcess();

    // 5. Complete Detail-Preserving HD Pixel Art Shader PostProcess (OFF by default!)
    this.syncPixelArtPostProcess();
  }

  private syncSsaoPostProcess(): void {
    const pp = this.postProcess;
    if (!pp.ssaoEnabled || this.isMobile) {
      if (this.ssaoPipeline) {
        this.ssaoPipeline.dispose();
        this.ssaoPipeline = null;
      }
      return;
    }
    if (!this.ssaoPipeline) {
      try {
        const ssao = new SSAO2RenderingPipeline(
          'wallaceSsao2',
          this.scene,
          { ssaoRatio: 0.5, blurRatio: 0.5 },
          [this.camera],
          false,
        );
        ssao.radius = 1.45;
        ssao.samples = 10;
        ssao.maxZ = 190;
        ssao.minZAspect = 0.45;
        ssao.expensiveBlur = false;
        ssao.bilateralSamples = 6;
        ssao.bilateralSoften = 0.2;
        ssao.bilateralTolerance = 1.0;
        this.ssaoPipeline = ssao;
      } catch {
        this.ssaoPipeline = null;
      }
    }
    if (this.ssaoPipeline) {
      this.ssaoPipeline.totalStrength = pp.ssaoStrength;
    }
  }

  private syncPixelArtPostProcess(): void {
    const pp = this.postProcess;
    if (!pp.pixelArtEnabled) {
      if (this.pixelArtPostProcess) {
        this.pixelArtPostProcess.dispose(this.camera);
        this.pixelArtPostProcess = null;
      }
      return;
    }

    if (!Effect.ShadersStore['wallacePixelArtFragmentShader']) {
      Effect.ShadersStore['wallacePixelArtFragmentShader'] = `
        precision highp float;
        varying vec2 vUV;
        uniform sampler2D textureSampler;
        uniform vec2 uScreenSize;
        uniform float uPixelSize;
        uniform float uPaletteSteps;
        uniform float uOutlineStrength;

        // 4x4 Bayer ordered dithering matrix for authentic smooth retro shading without muddiness!
        float bayer4(vec2 p) {
          vec2 c = mod(floor(p), 4.0);
          int x = int(c.x);
          int y = int(c.y);
          int idx = y * 4 + x;
          if (idx == 0) return 0.0 / 16.0;
          if (idx == 1) return 8.0 / 16.0;
          if (idx == 2) return 2.0 / 16.0;
          if (idx == 3) return 10.0 / 16.0;
          if (idx == 4) return 12.0 / 16.0;
          if (idx == 5) return 4.0 / 16.0;
          if (idx == 6) return 14.0 / 16.0;
          if (idx == 7) return 6.0 / 16.0;
          if (idx == 8) return 3.0 / 16.0;
          if (idx == 9) return 11.0 / 16.0;
          if (idx == 10) return 1.0 / 16.0;
          if (idx == 11) return 9.0 / 16.0;
          if (idx == 12) return 15.0 / 16.0;
          if (idx == 13) return 7.0 / 16.0;
          if (idx == 14) return 13.0 / 16.0;
          return 5.0 / 16.0;
        }

        void main() {
          vec2 grid = max(vec2(64.0), floor(uScreenSize / max(1.5, uPixelSize)));
          vec2 cell = floor(vUV * grid);
          vec2 qUV = (cell + 0.5) / grid;
          vec2 stepUV = 1.0 / grid;

          vec3 col = texture2D(textureSampler, qUV).rgb;

          // Detail-preserving quantized-grid Sobel ink outline (keeps golfer, ball, flag & trees crisp!)
          if (uOutlineStrength > 0.01) {
            vec3 cL = texture2D(textureSampler, qUV + vec2(-stepUV.x, 0.0)).rgb;
            vec3 cR = texture2D(textureSampler, qUV + vec2(stepUV.x, 0.0)).rgb;
            vec3 cU = texture2D(textureSampler, qUV + vec2(0.0, stepUV.y)).rgb;
            vec3 cD = texture2D(textureSampler, qUV + vec2(0.0, -stepUV.y)).rgb;
            float edge = length(cR - cL) + length(cU - cD);
            float ink = smoothstep(0.18, 0.52, edge) * uOutlineStrength;
            vec3 inkCol = col * 0.24 + vec3(0.03, 0.05, 0.11);
            col = mix(col, inkCol, clamp(ink, 0.0, 0.82));
          }

          // Vibrant HD-16-bit color quantization with crisp 4x4 Bayer ordered dithering
          float levels = max(4.0, uPaletteSteps);
          float dither = (bayer4(cell) - 0.5) * (0.62 / levels);
          col = clamp(col + dither, 0.0, 1.0);
          col = floor(col * levels + 0.5) / levels;

          // Subtle pixel-art vibrancy lift so greens, skies & arcade highlights pop cleanly
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          col = clamp(mix(vec3(lum), col, 1.12), 0.0, 1.0);

          gl_FragColor = vec4(col, 1.0);
        }
      `;
    }

    if (!this.pixelArtPostProcess) {
      const proc = new PostProcess(
        'wallacePixelArtPostProcess',
        'wallacePixelArt',
        ['uScreenSize', 'uPixelSize', 'uPaletteSteps', 'uOutlineStrength'],
        null,
        1.0,
        this.camera,
        Texture.NEAREST_SAMPLINGMODE,
        this.engine,
        false,
      );
      proc.onApply = (effect) => {
        effect.setFloat2(
          'uScreenSize',
          Math.max(1, this.engine.getRenderWidth()),
          Math.max(1, this.engine.getRenderHeight()),
        );
        effect.setFloat('uPixelSize', this.postProcess.pixelArtSize);
        effect.setFloat('uPaletteSteps', this.postProcess.pixelArtPaletteSteps);
        effect.setFloat('uOutlineStrength', this.postProcess.pixelArtOutline);
      };
      this.pixelArtPostProcess = proc;
    }
  }

  /**
   * Builds the EXACT Reference-Matched Golden 4-Point Glowing Compass Ring (parented around ball)
   * AND the Analytical SDF Luminous Translucent Golden Arrow with razor-crisp glowing rim border,
   * soft golden energy fill, and smooth transparent fade at the base — 2 triangles, 0.01ms GPU cost!
   */
  private buildAaaAimAndHeightArrows(): void {
    // 1. Rich Warm Golden-Yellow Unlit Compass Material (NEVER washes out to flat white under HDRI!)
    this.directionArrowMat = new PBRMaterial('aaaDirArrowMat', this.scene);
    this.directionArrowMat.albedoColor = Color3.FromHexString('#ffd84d');
    this.directionArrowMat.emissiveColor = Color3.FromHexString('#ffbd24');

    // 2. Modern Sleek Tactical 512x512 Glowing Golf Compass Texture (segmented dual rings + 36 precision degree ticks + crisp chevron pointer!)
    const haloTex = new DynamicTexture('wallaceCompassHaloTex', 512, this.scene, true);
    const ctx = haloTex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 512, 512);

    // Subtle translucent modern floor energy radiance
    const rGrad = ctx.createRadialGradient(256, 256, 36, 256, 256, 248);
    rGrad.addColorStop(0.0, 'rgba(255, 240, 160, 0.04)');
    rGrad.addColorStop(0.54, 'rgba(120, 230, 255, 0.11)');
    rGrad.addColorStop(0.70, 'rgba(255, 224, 102, 0.34)');
    rGrad.addColorStop(0.84, 'rgba(255, 198, 62, 0.14)');
    rGrad.addColorStop(1.0, 'rgba(255, 190, 40, 0.0)');
    ctx.fillStyle = rGrad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.save();
    // Sleek segmented outer precision arcs (modern HUD telemetry look!)
    const arcAngles: Array<[number, number]> = [
      [-Math.PI * 0.42, -Math.PI * 0.08],
      [Math.PI * 0.08, Math.PI * 0.42],
      [Math.PI * 0.58, Math.PI * 0.92],
      [Math.PI * 1.08, Math.PI * 1.42],
    ];
    for (const [a0, a1] of arcAngles) {
      ctx.beginPath();
      ctx.arc(256, 256, 194, a0, a1);
      ctx.strokeStyle = 'rgba(255, 218, 92, 0.42)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(256, 256, 194, a0, a1);
      ctx.strokeStyle = 'rgba(255, 248, 210, 0.88)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Crisp inner main luminous ring
    ctx.beginPath();
    ctx.arc(256, 256, 156, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 206, 62, 0.46)';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256, 256, 156, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff3b0';
    ctx.lineWidth = 5;
    ctx.stroke();

    // 36 fine modern precision degree tick marks around the inner bezel
    for (let deg = 0; deg < 360; deg += 10) {
      if (deg % 90 === 0) continue;
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 30 === 0;
      const rIn = isMajor ? 162 : 168;
      const rOut = isMajor ? 182 : 178;
      ctx.beginPath();
      ctx.moveTo(256 + Math.sin(rad) * rIn, 256 - Math.cos(rad) * rIn);
      ctx.lineTo(256 + Math.sin(rad) * rOut, 256 - Math.cos(rad) * rOut);
      ctx.strokeStyle = isMajor ? 'rgba(255, 248, 205, 0.86)' : 'rgba(255, 224, 128, 0.52)';
      ctx.lineWidth = isMajor ? 3.5 : 2;
      ctx.stroke();
    }

    // Hero modern forward (+Z) sleek glowing chevron dart (kept well inside canvas margin so glow never clips edge!)
    ctx.save();
    ctx.translate(256, 256);
    ctx.beginPath();
    ctx.moveTo(0, -234);
    ctx.lineTo(25, -180);
    ctx.lineTo(0, -194);
    ctx.lineTo(-25, -180);
    ctx.closePath();
    ctx.fillStyle = '#fff9d6';
    ctx.shadowColor = '#ffc83d';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.restore();

    // Minimalist modern E / S / W cardinal precision wedges
    for (const rotRad of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
      ctx.save();
      ctx.translate(256, 256);
      ctx.rotate(rotRad);
      ctx.beginPath();
      ctx.moveTo(0, -222);
      ctx.lineTo(15, -186);
      ctx.lineTo(0, -194);
      ctx.lineTo(-15, -186);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 244, 190, 0.92)';
      ctx.shadowColor = '#ffb71c';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    haloTex.hasAlpha = true;
    haloTex.wrapU = Texture.CLAMP_ADDRESSMODE;
    haloTex.wrapV = Texture.CLAMP_ADDRESSMODE;
    haloTex.update();
    this.compassGlowTex = haloTex;

    const haloMat = new StandardMaterial('aaaCompassHaloMat', this.scene);
    haloMat.diffuseTexture = haloTex;
    haloMat.opacityTexture = haloTex;
    haloMat.useAlphaFromDiffuseTexture = true;
    haloMat.emissiveColor = Color3.FromHexString('#ffe26b');
    haloMat.diffuseColor = Color3.Black();
    haloMat.specularColor = Color3.Black();
    haloMat.disableLighting = true;
    haloMat.disableDepthWrite = true;
    haloMat.alpha = 0.96;
    haloMat.zOffset = -3.5;
    this.compassHaloMat = haloMat;

    const registerArrowMesh = (m: Mesh) => {
      m.isPickable = false;
      m.receiveShadows = false;
    };

    // Subdivided terrain-conforming Golden Compass mesh centered under the player's feet (1 draw call, ZERO surface penetration!)
    const compassDisc = MeshBuilder.CreateGround(
      'aaaAimCompassRing',
      { width: 2.25, height: 2.25, subdivisions: 6, updatable: true },
      this.scene,
    );
    compassDisc.position.set(0, 0, 0);
    compassDisc.material = haloMat;
    compassDisc.parent = this.directionArrowRoot;
    const basePos = compassDisc.getVerticesData(VertexBuffer.PositionKind);
    if (basePos) {
      const vCount = basePos.length / 3;
      this.compassBaseLocalXZ = new Float32Array(vCount * 2);
      this.compassLivePositions = new Float32Array(basePos.length);
      for (let i = 0; i < vCount; i++) {
        this.compassBaseLocalXZ[i * 2] = basePos[i * 3];
        this.compassBaseLocalXZ[i * 2 + 1] = basePos[i * 3 + 2];
        this.compassLivePositions[i * 3] = basePos[i * 3];
        this.compassLivePositions[i * 3 + 1] = 0.018;
        this.compassLivePositions[i * 3 + 2] = basePos[i * 3 + 2];
      }
    }
    this.ballCompassRing = compassDisc;
    this.directionChevrons = [];
    registerArrowMesh(compassDisc);

    this.directionArrowRoot.setEnabled(false);

    // === 2. EXACT REFERENCE ANALYTICAL SDF LUMINOUS TRANSLUCENT GOLDEN ARROW (Crisp glowing edge + soft translucent fill!) ===
    this.heightArrowPivot.position.set(0, 0.06, 0.12);

    this.heightArrowMat = new PBRMaterial('aaaHeightArrowMat', this.scene);
    this.heightArrowMat.albedoColor = Color3.FromHexString('#ffe682');
    this.heightArrowMat.emissiveColor = Color3.FromHexString('#ffca42');

    Effect.ShadersStore['wallaceSdfArrowVertexShader'] = `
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
    Effect.ShadersStore['wallaceSdfArrowFragmentShader'] = `
        precision highp float;
        uniform vec3 uBaseColor;
        uniform vec3 uRimColor;
        uniform float uTime;
        uniform float uAlphaScale;
        varying vec2 vUv;

        // Exact 2D Signed Distance Field of a classic bold arcade arrow (vUv.x in [0..1], vUv.y in [0..1] base->tip!)
        float sdBox2(vec2 p, vec2 b) {
          vec2 d = abs(p) - b;
          return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
        }

        float sdIsosceles(vec2 p, vec2 q) {
          p.x = abs(p.x);
          vec2 a = p - q * clamp(dot(p, q) / dot(q, q), 0.0, 1.0);
          vec2 b = p - q * vec2(clamp(p.x / q.x, 0.0, 1.0), 1.0);
          float s = -sign(q.y);
          vec2 d = min(vec2(dot(a, a), s * (p.x * q.y - p.y * q.x)), vec2(dot(b, b), s * (p.y - q.y)));
          return -sqrt(d.x) * sign(d.y);
        }

        void main() {
          // Map UV into centered arrow space with generous margin around tip & wings so outer glow NEVER clips quad edges!
          vec2 p = vec2(vUv.x - 0.5, vUv.y);

          // Shaft rectangle: y from 0.06 to 0.64, half-width 0.105..0.132 (tapers slightly sleekly toward base!)
          float shaftHalfW = mix(0.105, 0.132, smoothstep(0.05, 0.62, p.y));
          float dShaft = sdBox2(p - vec2(0.0, 0.35), vec2(shaftHalfW, 0.29));

          // Bold crisp arrowhead triangle: tip at y = 0.85 (15% clear top margin!), base at y = 0.58, half-width = 0.31
          float dHead = sdIsosceles(vec2(p.x, 0.85 - p.y), vec2(0.31, 0.27));

          float d = min(dShaft, dHead);

          // Smooth base fade right above the golf ball
          float baseFade = smoothstep(0.04, 0.34, p.y);

          // Guaranteed zero-alpha feather well before EVERY quad boundary (eliminates any horizontal/side alpha line!)
          float edgeFadeX = smoothstep(0.0, 0.11, vUv.x) * smoothstep(1.0, 0.89, vUv.x);
          float edgeFadeY = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.87, vUv.y);
          float uvEdgeFade = edgeFadeX * edgeFadeY;

          // Soft outer golden bloom glow hugging outside the arrow silhouette (decays cleanly to 0 before quad edge!)
          float outerGlow = exp(-max(d, 0.0) * 24.0) * 0.40 * baseFade * uvEdgeFade;

          // Razor-crisp bright cream-gold outline border tracing the ENTIRE arrow silhouette!
          float inside = 1.0 - smoothstep(-0.008, 0.008, d);
          float rimBand = (1.0 - smoothstep(0.0, 0.029, abs(d))) * smoothstep(0.06, 0.22, p.y);

          // Soft translucent warm amber-gold interior fill with subtle rising energy shimmer
          float energyPulse = 0.92 + 0.08 * sin(p.y * 13.0 - uTime * 3.6);
          float fillAlpha = inside * mix(0.14, 0.62, smoothstep(0.06, 0.80, p.y)) * baseFade;

          // Bright incandescent rim & glowing translucent fill matching reference verbatim!
          vec3 col = mix(uBaseColor, uRimColor, clamp(rimBand * 0.92 + smoothstep(0.52, 0.84, p.y) * 0.38, 0.0, 1.0));
          col *= energyPulse;
          float alpha = clamp((fillAlpha + rimBand * 0.88 + outerGlow) * uvEdgeFade * uAlphaScale, 0.0, 0.96);

          if (alpha < 0.012) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `;

    const glowMat = new ShaderMaterial(
      'wallaceGlowArrowMat',
      this.scene,
      { vertex: 'wallaceSdfArrow', fragment: 'wallaceSdfArrow' },
      {
        attributes: ['position', 'uv'],
        uniforms: ['worldViewProjection', 'uBaseColor', 'uRimColor', 'uTime', 'uAlphaScale'],
        needAlphaBlending: true,
      },
    );
    glowMat.setColor3('uBaseColor', Color3.FromHexString('#ffbf2e'));
    glowMat.setColor3('uRimColor', Color3.FromHexString('#fff8d6'));
    glowMat.setFloat('uTime', 0);
    glowMat.setFloat('uAlphaScale', 1.0);
    glowMat.backFaceCulling = false;
    glowMat.needDepthPrePass = false;
    glowMat.zOffset = -1.5;
    this.glowArrowShaderMat = glowMat;

    // Single razor-sharp 2-triangle glowing arrow plane extending forward along +Z (extra UV margin so tip glow never clips!)
    const arrowPlane = MeshBuilder.CreateGround(
      'aaaGlowArrowSdfPlane',
      { width: 1.45, height: 2.88, subdivisions: 1 },
      this.scene,
    );
    arrowPlane.position.set(0, 0, 1.44);
    arrowPlane.material = glowMat;
    arrowPlane.parent = this.heightArrowPivot;
    registerArrowMesh(arrowPlane);
    this.mainArrowMesh = arrowPlane;

    // === 3. OPTIONAL CURVED DRAW (LEFT) & FADE (RIGHT) SDF GLOWING ARROWS (EXACT SAME LUMINOUS TRANSLUCENT STYLE!) ===
    Effect.ShadersStore['wallaceSdfCurvedArrowVertexShader'] = `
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
    Effect.ShadersStore['wallaceSdfCurvedArrowFragmentShader'] = `
        precision highp float;
        uniform vec3 uBaseColor;
        uniform vec3 uRimColor;
        uniform float uTime;
        uniform float uSide;
        uniform float uBend;
        uniform float uAlphaScale;
        varying vec2 vUv;

        float sdBox2(vec2 p, vec2 b) {
          vec2 d = abs(p) - b;
          return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
        }

        float sdIsosceles(vec2 p, vec2 q) {
          p.x = abs(p.x);
          vec2 a = p - q * clamp(dot(p, q) / dot(q, q), 0.0, 1.0);
          vec2 b = p - q * vec2(clamp(p.x / q.x, 0.0, 1.0), 1.0);
          float s = -sign(q.y);
          vec2 d = min(vec2(dot(a, a), s * (p.x * q.y - p.y * q.x)), vec2(dot(b, b), s * (p.y - q.y)));
          return -sqrt(d.x) * sign(d.y);
        }

        void main() {
          vec2 p = vec2(vUv.x - 0.5, vUv.y);

          // Smooth curved centerline sweeping outward in uSide (-1 = Draw left, +1 = Fade right)
          // Kept comfortably inside UV margins so outer glow NEVER clips at the tip or sides!
          float yClamped = clamp(p.y, 0.08, 0.70);
          float cx = uSide * uBend * (yClamped * yClamped - 0.36);
          float slope = 2.0 * uSide * uBend * yClamped;
          float perpScale = 1.0 / sqrt(1.0 + slope * slope);

          // Curved shaft SDF overlapping cleanly inside arrowhead base (0.08 .. 0.70 -> zero dividing seam!)
          float shaftHalfW = mix(0.060, 0.082, smoothstep(0.08, 0.62, p.y));
          float dxPerp = (p.x - cx) * perpScale;
          float dShaft = sdBox2(vec2(dxPerp, p.y - 0.39), vec2(shaftHalfW, 0.31));

          // Tangent-aligned crisp arrowhead seamlessly fused to the shaft tip (~17% clear top margin!)
          float headY = 0.61;
          float headCx = uSide * uBend * (headY * headY - 0.36);
          float headSlope = 2.0 * uSide * uBend * headY;
          float ang = atan(headSlope);
          float ca = cos(ang);
          float sa = sin(ang);
          vec2 hp = p - vec2(headCx, headY);
          // Rotate into tangent frame where +Y points forward along the curved tip!
          vec2 rp = vec2(hp.x * ca - hp.y * sa, hp.x * sa + hp.y * ca);
          float dHead = sdIsosceles(vec2(rp.x, 0.23 - rp.y), vec2(0.19, 0.22));

          float d = min(dShaft, dHead);

          float baseFade = smoothstep(0.06, 0.34, p.y);

          // Guaranteed zero-alpha feather well before EVERY quad boundary (eliminates any alpha line at tip/sides!)
          float edgeFadeX = smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.90, vUv.x);
          float edgeFadeY = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float uvEdgeFade = edgeFadeX * edgeFadeY;

          float outerGlow = exp(-max(d, 0.0) * 24.0) * 0.38 * baseFade * uvEdgeFade;
          float inside = 1.0 - smoothstep(-0.008, 0.008, d);
          float rimBand = (1.0 - smoothstep(0.0, 0.027, abs(d))) * smoothstep(0.08, 0.22, p.y);

          float energyPulse = 0.90 + 0.10 * sin(p.y * 12.0 - uTime * 3.8);
          float fillAlpha = inside * mix(0.14, 0.58, smoothstep(0.08, 0.78, p.y)) * baseFade;

          vec3 col = mix(uBaseColor, uRimColor, clamp(rimBand * 0.92 + smoothstep(0.50, 0.82, p.y) * 0.36, 0.0, 1.0));
          col *= energyPulse;
          float alpha = clamp((fillAlpha + rimBand * 0.88 + outerGlow) * uvEdgeFade * uAlphaScale, 0.0, 0.96);

          if (alpha < 0.012) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `;

    const createCurvedArrow = (name: string, side: -1 | 1, posX: number) => {
      const mat = new ShaderMaterial(
        `${name}Mat`,
        this.scene,
        { vertex: 'wallaceSdfCurvedArrow', fragment: 'wallaceSdfCurvedArrow' },
        {
          attributes: ['position', 'uv'],
          uniforms: ['worldViewProjection', 'uBaseColor', 'uRimColor', 'uTime', 'uSide', 'uBend', 'uAlphaScale'],
          needAlphaBlending: true,
        },
      );
      mat.setColor3('uBaseColor', Color3.FromHexString('#ffbf2e'));
      mat.setColor3('uRimColor', Color3.FromHexString('#fff8d6'));
      mat.setFloat('uTime', 0);
      mat.setFloat('uSide', side);
      mat.setFloat('uBend', 0.28);
      mat.setFloat('uAlphaScale', 0.42);
      mat.backFaceCulling = false;
      mat.needDepthPrePass = false;
      mat.zOffset = -1.5;

      const plane = MeshBuilder.CreateGround(
        name,
        { width: 1.10, height: 1.88, subdivisions: 1 },
        this.scene,
      );
      plane.position.set(posX, 0.92, 1.74);
      plane.material = mat;
      plane.parent = this.heightArrowPivot;
      plane.isPickable = true;
      plane.receiveShadows = false;
      return { mat, plane };
    };

    const drawRig = createCurvedArrow('wallaceDrawArrowPick', -1, -0.84);
    this.drawArrowShaderMat = drawRig.mat;
    this.drawArrowMesh = drawRig.plane;

    const fadeRig = createCurvedArrow('wallaceFadeArrowPick', 1, 0.84);
    this.fadeArrowShaderMat = fadeRig.mat;
    this.fadeArrowMesh = fadeRig.plane;

    this.heightArrowRoot.setEnabled(false);
  }

  private loadHdriPreset(preset: HdriPresetId): void {
    if (this.disposed) return;
    const loadToken = ++this.hdriLoadToken;
    this.hdriAbortController?.abort();
    const abortCtrl = new AbortController();
    this.hdriAbortController = abortCtrl;
    if (this.hdriTimeoutId !== null) {
      window.clearTimeout(this.hdriTimeoutId);
      this.hdriTimeoutId = null;
    }

    const cfg = TIME_OF_DAY_PRESETS.find((p) => p.id === preset) ?? TIME_OF_DAY_PRESETS[1];
    // On mobile phones, load our 1K compressed RGBE HDRI (1.43 MB vs 5.45 MB -> 4x faster load & decode!)
    const url =
      this.isMobile && cfg.id === 'puresky_2k'
        ? '/assets/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr'
        : cfg.hdrUrl;

    if (this.skybox) {
      this.skybox.dispose();
      this.skybox = null;
    }
    if (this.skyDomeMat) {
      this.skyDomeMat.dispose();
      this.skyDomeMat = null;
    }
    if (this.skyDomeTex) {
      this.skyDomeTex.dispose();
      this.skyDomeTex = null;
    }
    if (this.hdrTex) {
      // Detach from scene BEFORE disposing so scene.environmentTexture never points at a dead WebGL texture!
      if (this.scene.environmentTexture === this.hdrTex) {
        this.scene.environmentTexture = null;
      }
      this.hdrTex.dispose();
      this.hdrTex = null;
    }

    // 1. Load true 2K/4K floating-point HDRI for physical PBR IBL reflections (128px on mobile for 4x faster GPU startup!)
    let iblReady = Promise.resolve();
    try {
      const hdr = new HDRCubeTexture(url, this.scene, this.isMobile ? 128 : 256, false, true, false, true);
      this.hdrTex = hdr;
      iblReady = new Promise<void>((resolve) => {
        if (hdr.isReady()) {
          resolve();
          return;
        }
        const timer = window.setTimeout(() => {
          if (this.hdriTimeoutId === timer) this.hdriTimeoutId = null;
          resolve();
        }, 14000);
        this.hdriTimeoutId = timer;
        hdr.onLoadObservable.addOnce(() => {
          window.clearTimeout(timer);
          if (this.hdriTimeoutId === timer) this.hdriTimeoutId = null;
          resolve();
        });
      });
      this.scene.environmentTexture = hdr;
      this.scene.environmentIntensity = this.lighting.hdriIntensity;
    } catch {
      iblReady = Promise.resolve();
    }

    // 2. Stagger sky-dome RGBE decode until AFTER IBL finishes so two 50-96MB float32 RGBE buffers
    // NEVER exist in RAM at the same time (cuts peak startup/switch memory spike in half!).
    const domeReady = (async () => {
      try {
        await iblReady;
        await this.yieldToBrowser();
        if (this.disposed || loadToken !== this.hdriLoadToken) return;
        const res = await fetch(url, { signal: abortCtrl.signal });
        if (!res.ok || this.disposed || loadToken !== this.hdriLoadToken) return;
        const buf = await res.arrayBuffer();
        if (this.disposed || loadToken !== this.hdriLoadToken) return;
        const bytes = new Uint8Array(buf);
        const info = HDRTools.RGBE_ReadHeader(bytes);
        if (!info || info.width <= 0 || info.height <= 0) return;
        const floats = HDRTools.RGBE_ReadPixels(bytes, info);
        if (this.disposed || loadToken !== this.hdriLoadToken) return;
        const srcW = info.width;
        const srcH = info.height;
        const ds = this.isMobile && srcW >= 2048 ? 2 : srcW >= 4096 ? 2 : 1;
        const w = Math.floor(srcW / ds);
        const h = Math.floor(srcH / ds);
        const rgba = new Uint8Array(w * h * 4);
        const expGain = preset === 'sunset' ? 1.18 : preset === 'golden' ? 1.08 : preset === 'morning' ? 1.02 : 0.94;
        const invGamma = 1 / 2.2;
        const aces = (x: number) => Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));

        for (let y = 0; y < h; y++) {
          if (y > 0 && (y & 255) === 0) {
            await this.yieldToBrowser();
            if (this.disposed || loadToken !== this.hdriLoadToken) return;
          }
          const sy = y * ds;
          for (let x = 0; x < w; x++) {
            const p = (sy * srcW + x * ds) * 3;
            const rLin = Math.max(0, floats[p] * expGain);
            const gLin = Math.max(0, floats[p + 1] * expGain);
            const bLin = Math.max(0, floats[p + 2] * expGain);

            // True Filmic ACES curve preserves rich vivid sky-blue saturation AND crisp sunlit cloud contrast!
            const rTm = aces(rLin);
            const gTm = aces(gLin);
            const bTm = aces(bLin);

            const o = (y * w + x) * 4;
            rgba[o] = Math.min(255, Math.round(Math.pow(rTm, invGamma) * 255));
            rgba[o + 1] = Math.min(255, Math.round(Math.pow(gTm, invGamma) * 255));
            rgba[o + 2] = Math.min(255, Math.round(Math.pow(bTm, invGamma) * 255));
            rgba[o + 3] = 255;
          }
        }

        // Soft 2-pixel seamless wrap feather across the 0 <-> w-1 equirectangular edge so even slight source HDRI
        // edge mismatches are 100% invisible!
        for (let y = 0; y < h; y++) {
          const oL = (y * w) * 4;
          const oR = (y * w + (w - 1)) * 4;
          for (let c = 0; c < 3; c++) {
            const avg = Math.round((rgba[oL + c] + rgba[oR + c]) * 0.5);
            rgba[oL + c] = avg;
            rgba[oR + c] = avg;
          }
        }

        if (this.disposed || loadToken !== this.hdriLoadToken) return;

        // Clean any stale sky dome resources before creating the new ones
        if (this.skybox) {
          this.skybox.dispose();
          this.skybox = null;
        }
        if (this.skyDomeMat) {
          this.skyDomeMat.dispose();
          this.skyDomeMat = null;
        }
        if (this.skyDomeTex) {
          this.skyDomeTex.dispose();
          this.skyDomeTex = null;
        }

        // invertY = false so top-down RGBE sky zenith maps right-side-up to the top of the sky dome!
        // generateMipMaps = false + BILINEAR + WRAP_U completely eliminates the GPU atan() derivative mipmap seam!
        const tex = RawTexture.CreateRGBATexture(
          rgba,
          w,
          h,
          this.scene,
          false,
          false,
          Texture.BILINEAR_SAMPLINGMODE,
        );
        tex.wrapU = Texture.WRAP_ADDRESSMODE;
        tex.wrapV = Texture.CLAMP_ADDRESSMODE;
        tex.anisotropicFilteringLevel = 1;
        this.skyDomeTex = tex;

        // True 1:1 Unstretched Spherical Equirectangular Sky Dome Shader:
        // Preserves exact 1:1 UV aspect ratio (ZERO vertical/horizontal stretching!), razor-clear cloud contrast & vivid blue sky!
        if (!Effect.ShadersStore['wallaceSkyDomeVertexShader']) {
          Effect.ShadersStore['wallaceSkyDomeVertexShader'] = `
            precision highp float;
            attribute vec3 position;
            attribute vec2 uv;
            uniform mat4 worldViewProjection;
            varying vec2 vUv;
            varying vec3 vLocalDir;
            void main() {
              vUv = uv;
              vLocalDir = normalize(position);
              gl_Position = worldViewProjection * vec4(position, 1.0);
            }
          `;
          Effect.ShadersStore['wallaceSkyDomeFragmentShader'] = `
            precision highp float;
            uniform sampler2D uSkyTex;
            uniform vec3 uFogColor;
            uniform float uFogStrength;
            uniform float uSkyCloudScale;
            uniform float uSkyVerticalOffset;
            varying vec2 vUv;
            varying vec3 vLocalDir;
            void main() {
              // Exact spherical 1:1 equirectangular mapping directly from unit sphere direction (ZERO UV stretching!)
              vec3 d = normalize(vLocalDir);
              float azim = atan(d.z, d.x);
              float elevAngle = asin(clamp(d.y, -1.0, 1.0));
              // Optional gentle uniform elevation offset (keeps clouds 1:1 undistorted!)
              float shiftedElev = clamp(elevAngle + uSkyVerticalOffset * 0.42, -1.55, 1.55);
              // Uniform isotropic zoom only when user explicitly scales below 1.0 (default 1.0 = exact native 1:1!)
              // Hardware WRAP_U handles seamless 0<->1 wrap with zero atan()/fract() branch-cut artifacts!
              float u = azim / 6.28318530718 + 0.5;
              float v = clamp(0.5 - (shiftedElev / 3.14159265359) * uSkyCloudScale, 0.004, 0.996);
              vec2 baseUv = vec2(u, v);

              vec3 sky = texture2D(uSkyTex, baseUv).rgb;
              float elev = d.y;

              // Crisp micro-clarity sharpening on clouds above the sea horizon (makes clouds look razor-clear!)
              float aboveHoriz = smoothstep(0.03, 0.14, elev);
              if (aboveHoriz > 0.01) {
                vec2 sOff = vec2(0.0012, 0.0018);
                vec3 sAvg = (
                  texture2D(uSkyTex, vec2(baseUv.x + sOff.x, baseUv.y)).rgb +
                  texture2D(uSkyTex, vec2(baseUv.x - sOff.x, baseUv.y)).rgb +
                  texture2D(uSkyTex, vec2(baseUv.x, clamp(baseUv.y + sOff.y, 0.004, 0.996))).rgb +
                  texture2D(uSkyTex, vec2(baseUv.x, clamp(baseUv.y - sOff.y, 0.004, 0.996))).rgb
                ) * 0.25;
                sky = clamp(sky + (sky - sAvg) * (0.48 * aboveHoriz), vec3(0.0), vec3(1.0));
              }

              // Vivid azure sky blue & crisp sunlit cloud contrast (deepens clear blue sky while keeping clouds bright white!)
              float lum = dot(sky, vec3(0.299, 0.587, 0.114));
              float blueMask = clamp((sky.b - sky.r) * 2.8, 0.0, 1.0);
              float satBoost = 1.18 + 0.26 * blueMask;
              sky = clamp(mix(vec3(lum), sky, satBoost), vec3(0.0), vec3(1.0));
              // Gentle S-curve clarity lift: crisp sculpted cloud shadows & vivid rich blue sky!
              sky = mix(sky, pow(max(sky, vec3(0.001)), vec3(1.08)), 0.65);

              // Subtle low horizon mist blur hugging ONLY right at the back sea mountain waterline (never smears clouds above!)
              float softHorizonMask = 1.0 - smoothstep(-0.01, 0.068, elev);
              if (softHorizonMask > 0.01) {
                vec2 blurOff = vec2(0.004, 0.003) * softHorizonMask;
                vec3 skyBlur = (
                  sky * 0.4 +
                  texture2D(uSkyTex, vec2(baseUv.x + blurOff.x, clamp(baseUv.y + blurOff.y, 0.004, 0.996))).rgb * 0.15 +
                  texture2D(uSkyTex, vec2(baseUv.x - blurOff.x, clamp(baseUv.y + blurOff.y, 0.004, 0.996))).rgb * 0.15 +
                  texture2D(uSkyTex, vec2(baseUv.x + blurOff.x, clamp(baseUv.y - blurOff.y, 0.004, 0.996))).rgb * 0.15 +
                  texture2D(uSkyTex, vec2(baseUv.x - blurOff.x, clamp(baseUv.y - blurOff.y, 0.004, 0.996))).rgb * 0.15
                );
                sky = mix(sky, mix(skyBlur, uFogColor, 0.22), softHorizonMask * 0.52);
              }
              if (uFogStrength > 0.001) {
                float horizonBand = 1.0 - smoothstep(-0.04, 0.34 + uFogStrength * 0.28, elev);
                float zenithVeil = uFogStrength * 0.16;
                float blend = clamp(horizonBand * (0.45 + 0.55 * uFogStrength) + zenithVeil, 0.0, 0.94);
                sky = mix(sky, uFogColor, blend);
              }
              gl_FragColor = vec4(sky, 1.0);
            }
          `;
        }

        const mat = new ShaderMaterial(
          'wallaceCrispSkyDomeMat',
          this.scene,
          { vertex: 'wallaceSkyDome', fragment: 'wallaceSkyDome' },
          {
            attributes: ['position', 'uv'],
            uniforms: ['worldViewProjection', 'uFogColor', 'uFogStrength', 'uSkyCloudScale', 'uSkyVerticalOffset'],
            samplers: ['uSkyTex'],
          },
        );
        mat.setTexture('uSkyTex', tex);
        mat.setColor3('uFogColor', this.scene.fogColor);
        mat.setFloat(
          'uFogStrength',
          this.postProcess.fogEnabled ? Math.min(1, this.postProcess.fogDensity / 0.0085) : 0,
        );
        mat.setFloat('uSkyCloudScale', this.lighting.skyCloudScale);
        mat.setFloat('uSkyVerticalOffset', this.lighting.skyVerticalOffset);
        mat.backFaceCulling = false;
        this.skyDomeMat = mat;

        const dome = MeshBuilder.CreateSphere(
          'wallaceCrispSkyDome',
          { diameter: 1650, segments: this.isMobile ? 32 : 64, sideOrientation: Mesh.BACKSIDE },
          this.scene,
        );
        dome.material = mat;
        dome.infiniteDistance = true;
        dome.isPickable = false;
        dome.applyFog = false;
        dome.rotation.y = (this.lighting.sunAzimuthDeg * Math.PI) / 180 + this.skyDriftRad;
        this.skybox = dome;
      } catch {
        if (!this.disposed && loadToken === this.hdriLoadToken && this.hdrTex && !this.skybox) {
          this.skybox = this.scene.createDefaultSkybox(this.hdrTex, true, 1500, 0.0);
        }
      }
    })();

    this.hdrReadyPromise = Promise.all([iblReady, domeReady]).then(() => undefined);
  }

  public async applyTimeOfDayPreset(presetId: HdriPresetId): Promise<void> {
    const cfg = TIME_OF_DAY_PRESETS.find((p) => p.id === presetId);
    if (!cfg) return;
    const presetChanged = cfg.id !== this.lighting.hdriPreset;
    this.lighting = { ...cfg.settings };

    if (presetChanged) {
      // Show preloader overlay until BOTH the 2K sky dome & IBL cubemap + GPU shaders are 100% ready!
      this.presetLoadingLabel = `Loading ${cfg.label}...`;
      this.pushHudSnapshot(true);

      try {
        this.loadHdriPreset(cfg.id);
        await this.hdrReadyPromise;
        if (this.disposed) return;

        this.applyLightingSettings();
        await this.waitSceneReadyWithTimeout(10000);
        if (this.disposed) return;

        // Warm up 2 full GPU frames behind the preloader so reveal is instantaneous with zero pop-in
        if (!this.contextLost && !this.renderHalted && this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0) {
          this.scene.render();
          this.scene.render();
        }
      } catch (err) {
        console.warn('[WallaceCreekEngine] Time-of-day preset transition warning:', err);
      } finally {
        if (!this.disposed) {
          this.presetLoadingLabel = null;
          this.pushHudSnapshot(true);
        }
      }
      return;
    }

    this.applyLightingSettings();
    this.pushHudSnapshot(true);
  }

  public updateLighting(partial: Partial<LightingSettings>): void {
    const presetChanged = partial.hdriPreset && partial.hdriPreset !== this.lighting.hdriPreset;
    const next = { ...this.lighting, ...partial };

    // If Time-of-Day slider moved, compute realistic linked solar elevation & azimuth arc!
    if (partial.timeOfDayHour !== undefined && partial.sunElevationDeg === undefined) {
      const hr = Math.max(6.0, Math.min(19.0, partial.timeOfDayHour));
      const dayFrac = (hr - 6.0) / 13.0; // 0 = 6:00 dawn, 0.5 = 12:30 noon, 1 = 19:00 dusk
      next.sunElevationDeg = Math.round(7 + Math.sin(dayFrac * Math.PI) * 58);
      next.sunAzimuthDeg = Math.round((85 + dayFrac * 195) % 360);
    }

    this.lighting = next;
    if (presetChanged && partial.hdriPreset) {
      this.loadHdriPreset(partial.hdriPreset);
    }
    this.applyLightingSettings();
    this.pushHudSnapshot(true);
  }

  private applyLightingSettings(): void {
    const azRad = (this.lighting.sunAzimuthDeg * Math.PI) / 180;
    const elRad = (Math.max(6, Math.min(82, this.lighting.sunElevationDeg)) * Math.PI) / 180;
    const dirX = -Math.sin(azRad) * Math.cos(elRad);
    const dirY = -Math.sin(elRad);
    const dirZ = -Math.cos(azRad) * Math.cos(elRad);
    this.sunLight.direction.set(dirX, dirY, dirZ).normalize();
    this.sunLight.intensity = this.lighting.sunIntensity;

    // Warm golden/sunset hue shifts smoothly with Sun Elevation!
    const lowSunT = Math.max(0, Math.min(1, 1 - (this.lighting.sunElevationDeg - 7) / 26));
    this.sunLight.diffuse.set(1.0, 0.97 - lowSunT * 0.28, 0.9 - lowSunT * 0.52);

    this.scene.environmentIntensity = this.lighting.hdriIntensity;
    if (this.hdrTex) {
      this.hdrTex.rotationY = azRad;
    }
    if (this.skybox) {
      this.skybox.rotation.y = azRad + this.skyDriftRad;
    }
    if (this.skyDomeMat) {
      this.skyDomeMat.setFloat('uSkyCloudScale', this.lighting.skyCloudScale);
      this.skyDomeMat.setFloat('uSkyVerticalOffset', this.lighting.skyVerticalOffset);
    }
    if (this.pipeline?.imageProcessing) {
      this.pipeline.imageProcessing.exposure = this.lighting.exposure;
    } else if (this.scene.imageProcessingConfiguration) {
      this.scene.imageProcessingConfiguration.exposure = this.lighting.exposure;
    }
    // Keep Fog color, Sky Dome horizon mist, Bloom scatter & Sun Lens Flare synced with live Sun!
    this.applyPostProcessSettings();
    this.syncSunFlareToCamera();
  }

  private syncSunFlareToCamera(): void {
    if (!this.postProcess.lensFlareEnabled) return;
    const camPos = this.camera.position;
    const d = this.sunLight.direction;
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    const sx = -d.x / len;
    const sy = -d.y / len;
    const sz = -d.z / len;
    if (this.sunFlareEmitter) {
      this.sunFlareEmitter.position.set(camPos.x + sx * 520, camPos.y + sy * 520, camPos.z + sz * 520);
    }
    if (this.sunCoronaMesh) {
      this.sunCoronaMesh.position.set(camPos.x + sx * 485, camPos.y + sy * 485, camPos.z + sz * 485);
    }
  }

  private async loadHole(initialHole: HoleDefinition): Promise<void> {
    this.currentHole = initialHole;
    this.phase = 'loading';
    this.loadProgress = 12;
    this.loadMessage = `Loading Wallace Creek Course...`;
    this.pushHudSnapshot(true);

    const readyHoles = WALLACE_CREEK_COURSE.filter((h) => h.ready && (this.isMobile && h.mobileGlbUrl ? h.mobileGlbUrl : h.glbUrl));
    if (readyHoles.length === 0) return;

    try {
      // Load ALL ready course holes IN PARALLEL for fastest possible startup (Hole 1 + optimized 0.98 MB Hole 2)!
      const progressByHole = new Map<number, number>();
      const loadedHoles = await Promise.all(
        readyHoles.map(async (holeDef) => {
          const url = (this.isMobile && holeDef.mobileGlbUrl ? holeDef.mobileGlbUrl : holeDef.glbUrl)!;
          const res = await SceneLoader.ImportMeshAsync(
            '',
            '',
            url,
            this.scene,
            (evt) => {
              if (this.disposed) return;
              if (evt.lengthComputable && evt.total > 0) {
                progressByHole.set(holeDef.number, evt.loaded / evt.total);
                let sum = 0;
                for (const h of readyHoles) sum += progressByHole.get(h.number) ?? 0;
                const avg = sum / readyHoles.length;
                this.loadProgress = Math.min(92, Math.round(12 + avg * 80));
                this.loadMessage = `Loading 3D Course Meshes (${this.loadProgress}%)...`;
                this.pushHudSnapshot(false);
              }
            },
            '.glb',
          );
          progressByHole.set(holeDef.number, 1);
          return { holeDef, result: res };
        }),
      );
      if (this.disposed) return;

      this.loadProgress = 94;
      this.loadMessage = 'Sharing PBR materials, instancing props & calibrating physics...';
      this.pushHudSnapshot(true);

      const allMeshes: AbstractMesh[] = [];
      const allTransformNodes: TransformNode[] = [];
      const allAnimationGroups: AnimationGroup[] = [];
      // Seat all Hole 2 elements rigidly -1.6m so Hole 2's green banks (-16.23 -> -17.83) plunge 1.27m solidly
      // into the water plane (-16.56) while keeping ALL 4 Hole 2 islands (tee, pine landing island, bunker & green)
      // 100% dry, visible, and playable above the water!
      const HOLE_2_Y_OFFSET_M = -1.6;
      for (const lh of loadedHoles) {
        if (lh.holeDef.number === 2) {
          for (const m of lh.result.meshes) {
            if (!m.parent) m.position.y += HOLE_2_Y_OFFSET_M;
          }
          for (const t of lh.result.transformNodes) {
            if (!t.parent) t.position.y += HOLE_2_Y_OFFSET_M;
          }
        }
        for (const m of lh.result.meshes) {
          m.computeWorldMatrix(true);
          m.refreshBoundingInfo({});
          allMeshes.push(m);
        }
        for (const t of lh.result.transformNodes) {
          t.computeWorldMatrix(true);
          allTransformNodes.push(t);
        }
        for (const ag of lh.result.animationGroups) {
          allAnimationGroups.push(ag);
        }
      }

      this.pickableSurfaces = [];
      this.treeMeshColliders = [];
      this.glbTreeMinimapMarkers = [];
      this.occludableProps = [];
      this.cameraSolidBoxes = [];
      this.cloudMeshes = [];
      this.holeRuntimes.clear();
      this.holeDistancesByNumber = {};

      const greenMeshes: AbstractMesh[] = [];
      const teeInnerMeshes: AbstractMesh[] = [];
      const teeOuterMeshes: AbstractMesh[] = [];
      const fringeMeshes: AbstractMesh[] = [];
      const roughMeshes: AbstractMesh[] = [];
      const bankMeshes: AbstractMesh[] = [];
      const bunkerMeshes: AbstractMesh[] = [];
      const bunkerFringeMeshes: AbstractMesh[] = [];
      const teeMarkerLogMeshes: AbstractMesh[] = [];
      const teeSignMeshes: AbstractMesh[] = [];
      const golferMeshes: AbstractMesh[] = [];
      const sharedPropMaterials = new Map<string, Material>();
      const redundantMaterialsToDispose = new Set<Material>();

      // Build ONE shared glossy reflective enamel PBR material for ALL 3D tee signs (Hole 1 + Hole 2+)!
      this.sharedTeeSignMat?.dispose();
      const sharedSignMat = new PBRMaterial('wallaceSharedTeeSignMat', this.scene);
      sharedSignMat.albedoColor = Color3.FromHexString('#f0f8f5');
      sharedSignMat.metallic = 0.16;
      sharedSignMat.roughness = 0.11;
      sharedSignMat.specularIntensity = 1.0;
      sharedSignMat.environmentIntensity = 1.55;
      sharedSignMat.clearCoat.isEnabled = true;
      sharedSignMat.clearCoat.intensity = 1.0;
      sharedSignMat.clearCoat.roughness = 0.03;
      this.sharedTeeSignMat = sharedSignMat;

      let waterShoreBounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null = null;
      const expandWaterBounds = (bbMinX: number, bbMaxX: number, bbMinZ: number, bbMaxZ: number) => {
        if (!waterShoreBounds) {
          waterShoreBounds = { minX: bbMinX - 45, maxX: bbMaxX + 45, minZ: bbMinZ - 55, maxZ: bbMaxZ + 55 };
        } else {
          waterShoreBounds.minX = Math.min(waterShoreBounds.minX, bbMinX - 45);
          waterShoreBounds.maxX = Math.max(waterShoreBounds.maxX, bbMaxX + 45);
          waterShoreBounds.minZ = Math.min(waterShoreBounds.minZ, bbMinZ - 55);
          waterShoreBounds.maxZ = Math.max(waterShoreBounds.maxZ, bbMaxZ + 55);
        }
      };

      let armatureNode: TransformNode | AbstractMesh | null = null;
      let golfClubMesh: AbstractMesh | null = null;

      interface PerHoleScan {
        holeDef: HoleDefinition;
        holeMeshes: AbstractMesh[];
        greenMeshes: AbstractMesh[];
        teeOuterMeshes: AbstractMesh[];
        bunkerMeshes: AbstractMesh[];
        teeMarkerLogs: AbstractMesh[];
        teeBallSource: AbstractMesh | null;
        flagMesh: AbstractMesh | null;
      }
      const perHoleScans: PerHoleScan[] = [];

      for (const { holeDef, result } of loadedHoles) {
        const scan: PerHoleScan = {
          holeDef,
          holeMeshes: result.meshes,
          greenMeshes: [],
          teeOuterMeshes: [],
          bunkerMeshes: [],
          teeMarkerLogs: [],
          teeBallSource: null,
          flagMesh: null,
        };
        perHoleScans.push(scan);

        for (const mesh of result.meshes) {
          const lowerName = mesh.name.toLowerCase();
          const lowerMatName = (mesh.material?.name ?? '').toLowerCase();

          // Hide Blender reference mockup planes AND completely remove brown/white background mountains for max FPS & mobile responsiveness!
          if (
            lowerName.includes('menu_temp_overlay') ||
            lowerName.includes('golf_game_with_characters') ||
            lowerName.includes('overlay') ||
            lowerName.includes('mountain') ||
            lowerMatName === 'material' ||
            lowerMatName === 'material_1'
          ) {
            mesh.isVisible = false;
            mesh.isPickable = false;
            mesh.setEnabled(false);
            if (lowerName.includes('mountain') || lowerMatName === 'material' || lowerMatName === 'material_1') {
              mesh.dispose(false, true);
            }
            continue;
          }

          // Identify tee ball placeholder
          if (lowerName === 'sphere' || (lowerName.startsWith('sphere.') && !scan.teeBallSource)) {
            scan.teeBallSource = mesh;
            mesh.isVisible = false;
            mesh.isPickable = false;
            mesh.setEnabled(false);
            continue;
          }

          // Identify old static GLB flagstick / pin primitives — keep exact pin coordinates, hide static mesh for our AAA Animated Flagstick!
          if (lowerName.includes('gc flag') || lowerName.includes('flag') || lowerMatName.includes('flag')) {
            if (!scan.flagMesh) scan.flagMesh = mesh;
            mesh.isVisible = false;
            mesh.isPickable = false;
            mesh.setEnabled(false);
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
            golferMeshes.push(mesh);
            if (this.shadowGen) this.shadowGen.addShadowCaster(mesh, false);
            continue;
          }

          // Style ALL 3D tee signs (Hole 1 + Hole 2+) with ONE shared glossy reflective enamel clearcoat PBR & seat onto ground!
          if (lowerName.startsWith('text')) {
            mesh.isPickable = false;
            mesh.receiveShadows = true;
            mesh.material = sharedSignMat;
            teeSignMeshes.push(mesh);
            if (this.shadowGen) this.shadowGen.addShadowCaster(mesh, false);
            continue;
          }

          // Whitelist ONLY true landable course terrain, water, and bridge — EVERY other object casts crisp shadows!
          const matName = mesh.material?.name ?? '';
          const isCourseTerrain =
            lowerName.startsWith('hole_geo_main') ||
            lowerName.includes('water') ||
            lowerName.includes('bridge') ||
            matName.toLowerCase().includes('tee_box') ||
            matName.toLowerCase().includes('sand_bunker') ||
            matName.toLowerCase().includes('bunker_fringe') ||
            matName.toLowerCase() === 'green' ||
            matName.toLowerCase() === 'fringe' ||
            matName.toLowerCase() === 'rough' ||
            matName.toLowerCase().includes('banks');

          if (mesh.getTotalVertices() > 0) {
            mesh.receiveShadows = true;
            const isRockMesh =
              lowerName.startsWith('object_104') ||
              lowerName.startsWith('object_106') ||
              lowerName === 'object_108' ||
              lowerName === 'object_110' ||
              lowerName.startsWith('object_112') ||
              lowerName.includes('rock');

            if (!isCourseTerrain) {
              // Material Instancing / Deduplication across Hole 1 + Hole 2+:
              // Reuse Hole 1's already-loaded WebP/PBR materials so ZERO duplicate shaders or textures exist in VRAM!
              if (mesh.material && lowerMatName) {
                const existingShared = sharedPropMaterials.get(lowerMatName);
                if (existingShared && existingShared !== mesh.material) {
                  redundantMaterialsToDispose.add(mesh.material);
                  mesh.material = existingShared;
                } else if (!existingShared) {
                  sharedPropMaterials.set(lowerMatName, mesh.material);
                }
              }

              if (lowerName.includes('log_low')) {
                teeMarkerLogMeshes.push(mesh);
                scan.teeMarkerLogs.push(mesh);
              } else {
                mesh.freezeWorldMatrix();
              }
              const isSkyCloud = lowerName.includes('cloud');
              const isDistantMountain = lowerName.includes('mountain');
              if (isSkyCloud) {
                // Soft volumetric sunlit cumulus cloud shader matching the sky & menu cumulus clouds!
                if (!this.softCloudShaderMat) {
                  if (!Effect.ShadersStore['wallaceSoftVolCloudVertexShader']) {
                    Effect.ShadersStore['wallaceSoftVolCloudVertexShader'] = `
                      precision highp float;
                      attribute vec3 position;
                      attribute vec3 normal;
                      uniform mat4 world;
                      uniform mat4 worldViewProjection;
                      varying vec3 vWorldPos;
                      varying vec3 vWorldNormal;
                      void main() {
                        vec4 wp = world * vec4(position, 1.0);
                        vWorldPos = wp.xyz;
                        vWorldNormal = normalize((world * vec4(normal, 0.0)).xyz);
                        gl_Position = worldViewProjection * vec4(position, 1.0);
                      }
                    `;
                    Effect.ShadersStore['wallaceSoftVolCloudFragmentShader'] = `
                      precision highp float;
                      uniform float uTime;
                      uniform vec3 uCameraPos;
                      uniform vec3 uSunDir;
                      varying vec3 vWorldPos;
                      varying vec3 vWorldNormal;

                      float clHash(vec3 p) {
                        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
                        p += dot(p, p.yxz + 33.33);
                        return fract((p.x + p.y) * p.z);
                      }

                      float clNoise(vec3 p) {
                        vec3 i = floor(p);
                        vec3 f = fract(p);
                        f = f * f * (3.0 - 2.0 * f);
                        return mix(
                          mix(
                            mix(clHash(i), clHash(i + vec3(1, 0, 0)), f.x),
                            mix(clHash(i + vec3(0, 1, 0)), clHash(i + vec3(1, 1, 0)), f.x),
                            f.y
                          ),
                          mix(
                            mix(clHash(i + vec3(0, 0, 1)), clHash(i + vec3(1, 0, 1)), f.x),
                            mix(clHash(i + vec3(0, 1, 1)), clHash(i + vec3(1, 1, 1)), f.x),
                            f.y
                          ),
                          f.z
                        );
                      }

                      void main() {
                        vec3 N = normalize(vWorldNormal);
                        vec3 V = normalize(uCameraPos - vWorldPos);
                        vec3 L = normalize(-uSunDir);

                        vec3 sampleP = vWorldPos * 0.085 + vec3(uTime * 0.045, 0.0, -uTime * 0.02);
                        float billow = clNoise(sampleP) * 0.65 + clNoise(sampleP * 2.15 + 3.7) * 0.35;

                        float ndv = abs(dot(N, V));
                        float edgeSoft = smoothstep(0.08, 0.64, ndv + (billow - 0.5) * 0.32);

                        float topLight = clamp(N.y * 0.55 + 0.50 + dot(N, L) * 0.25 + (billow - 0.5) * 0.28, 0.0, 1.0);
                        vec3 shadowUnder = vec3(0.75, 0.85, 0.95);
                        vec3 brightCrown = vec3(1.00, 0.995, 0.98);
                        vec3 silverRim = vec3(1.00, 0.985, 0.93);

                        vec3 col = mix(shadowUnder, brightCrown, smoothstep(0.16, 0.86, topLight));
                        float rim = (1.0 - smoothstep(0.28, 0.82, ndv)) * smoothstep(0.35, 0.9, topLight);
                        col = mix(col, silverRim, rim * 0.38);

                        float alpha = clamp(edgeSoft * 0.82, 0.0, 0.86);
                        if (alpha < 0.02) discard;
                        gl_FragColor = vec4(col, alpha);
                      }
                    `;
                  }

                  const volMat = new ShaderMaterial(
                    'wallaceSoftVolCloudMat',
                    this.scene,
                    { vertex: 'wallaceSoftVolCloud', fragment: 'wallaceSoftVolCloud' },
                    {
                      attributes: ['position', 'normal'],
                      uniforms: ['world', 'worldViewProjection', 'uTime', 'uCameraPos', 'uSunDir'],
                      needAlphaBlending: true,
                    },
                  );
                  volMat.backFaceCulling = true;
                  volMat.disableDepthWrite = true;
                  volMat.setFloat('uTime', 0);
                  volMat.setVector3('uCameraPos', this.camera.position);
                  volMat.setVector3('uSunDir', this.sunLight.direction);
                  this.softCloudShaderMat = volMat;
                }
                mesh.material = this.softCloudShaderMat;
                mesh.receiveShadows = false;
                mesh.applyFog = this.postProcess.fogEnabled;
                this.cloudMeshes.push(mesh);
              }
              const isHiddenTeeHelper = lowerName === 'circle' || lowerName.startsWith('circle.');
              if (this.shadowGen && !isSkyCloud && !isDistantMountain && !isHiddenTeeHelper) {
                this.shadowGen.addShadowCaster(mesh, false);
              }
              if (isRockMesh) {
                mesh.isPickable = true;
                const bb = mesh.getBoundingInfo().boundingBox;
                this.pickableSurfaces.push({
                  mesh,
                  surface: 'rock',
                  minX: bb.minimumWorld.x - 0.6,
                  maxX: bb.maximumWorld.x + 0.6,
                  minZ: bb.minimumWorld.z - 0.6,
                  maxZ: bb.maximumWorld.z + 0.6,
                });
              } else {
                mesh.isPickable = false;
              }
              const propMatLow = matName.toLowerCase();
              const isTreeTrunkMat =
                propMatLow.includes('material.013') ||
                propMatLow.includes('material.016') ||
                propMatLow.includes('material tree 2') ||
                propMatLow.includes('material.003');
              const isTreeLeavesMat =
                propMatLow.includes('material.014') ||
                propMatLow.includes('material.011') ||
                propMatLow.includes('material.012') ||
                propMatLow.includes('chioma') ||
                propMatLow.includes('material.004') ||
                propMatLow.includes('material.027') ||
                propMatLow.includes('material.033') ||
                propMatLow.includes('material.052');
              if (isTreeTrunkMat || isTreeLeavesMat) {
                const tbb = mesh.getBoundingInfo().boundingBox;
                this.treeMeshColliders.push({
                  mesh,
                  kind: isTreeTrunkMat ? 'trunk' : 'leaves',
                  minX: tbb.minimumWorld.x - 0.15,
                  maxX: tbb.maximumWorld.x + 0.15,
                  minY: tbb.minimumWorld.y - 0.15,
                  maxY: tbb.maximumWorld.y + 0.15,
                  minZ: tbb.minimumWorld.z - 0.15,
                  maxZ: tbb.maximumWorld.z + 0.15,
                });
                if (
                  isTreeLeavesMat &&
                  !propMatLow.includes('material.027') &&
                  !propMatLow.includes('material.033') &&
                  !propMatLow.includes('material.052')
                ) {
                  const rad = Math.max(
                    1.2,
                    Math.min(5.2, Math.hypot(tbb.maximumWorld.x - tbb.minimumWorld.x, tbb.maximumWorld.z - tbb.minimumWorld.z) * 0.36),
                  );
                  const kind: MinimapTreeMarker['kind'] = propMatLow.includes('material.004')
                    ? 'blossom'
                    : propMatLow.includes('material.014')
                      ? 'pine'
                      : 'leaf';
                  this.glbTreeMinimapMarkers.push({
                    x: tbb.centerWorld.x,
                    z: tbb.centerWorld.z,
                    r: rad,
                    kind,
                  });
                }
              }
              if (!isSkyCloud && !isDistantMountain) {
                const bs = mesh.getBoundingInfo().boundingSphere;
                const bb = mesh.getBoundingInfo().boundingBox;
                const sizeY = bb.maximumWorld.y - bb.minimumWorld.y;
                const propMatLower = matName.toLowerCase();
                const isAnyRockProp =
                  isRockMesh ||
                  propMatLower.includes('rock') ||
                  propMatLower.includes('stone') ||
                  propMatLower.includes('material.030') ||
                  propMatLower.includes('material.021');
                const isLowGroundProp =
                  propMatLower.includes('material.001') ||
                  propMatLower.includes('material.005') ||
                  propMatLower.includes('material.081') ||
                  propMatLower.includes('material.017') ||
                  lowerName.includes('tee_marker') ||
                  sizeY < (isAnyRockProp ? 0.65 : 1.25);
                const maxAllowedRadius = isAnyRockProp ? 85 : 28;
                if (!isLowGroundProp && bs.radiusWorld > 0.45 && bs.radiusWorld < maxAllowedRadius) {
                  this.occludableProps.push({
                    mesh,
                    isRock: isAnyRockProp,
                    center: bs.centerWorld.clone(),
                    radius: bs.radiusWorld,
                    minX: bb.minimumWorld.x,
                    maxX: bb.maximumWorld.x,
                    minY: bb.minimumWorld.y,
                    maxY: bb.maximumWorld.y,
                    minZ: bb.minimumWorld.z,
                    maxZ: bb.maximumWorld.z,
                  });
                }
              }
            } else {
              // Collect green, tee boxes, fringe, rough, banks & bunkers across ALL holes for shared Parametric PBR Shaders!
              const lowerMat = matName.toLowerCase();
              if (lowerMat === 'green') {
                greenMeshes.push(mesh);
                scan.greenMeshes.push(mesh);
              } else if (lowerMat === 'tee_box_inner' || lowerMat === 'tee_box_outer') {
                teeOuterMeshes.push(mesh);
                scan.teeOuterMeshes.push(mesh);
              } else if (lowerMat === 'fringe') {
                fringeMeshes.push(mesh);
              } else if (lowerMat === 'rough') {
                roughMeshes.push(mesh);
              } else if (lowerMat.includes('banks')) {
                bankMeshes.push(mesh);
              } else if (lowerMat.includes('bunker') && lowerMat.includes('fringe')) {
                bunkerFringeMeshes.push(mesh);
              } else if (lowerMat.includes('sand_bunker') || (lowerMat.includes('bunker') && !lowerMat.includes('fringe'))) {
                bunkerMeshes.push(mesh);
                scan.bunkerMeshes.push(mesh);
              } else {
                this.upgradeProceduralCourseMaterial(mesh, matName);
              }
              const surface = classifyMaterialToSurface(matName, mesh.name);
              mesh.isPickable = true;
              mesh.alwaysSelectAsActiveMesh = true;
              mesh.freezeWorldMatrix();
              const bb = mesh.getBoundingInfo().boundingBox;

              if (surface === 'water') {
                mesh.isVisible = false;
                mesh.isPickable = false;
                this.waterLevelY = bb.maximumWorld.y;
                this.hasWaterPlane = true;
                expandWaterBounds(bb.minimumWorld.x, bb.maximumWorld.x, bb.minimumWorld.z, bb.maximumWorld.z);
              } else {
                expandWaterBounds(bb.minimumWorld.x, bb.maximumWorld.x, bb.minimumWorld.z, bb.maximumWorld.z);
                this.pickableSurfaces.push({
                  mesh,
                  surface,
                  minX: bb.minimumWorld.x - 1,
                  maxX: bb.maximumWorld.x + 1,
                  minZ: bb.minimumWorld.z - 1,
                  maxZ: bb.maximumWorld.z + 1,
                });
              }
              if (this.shadowGen && surface === 'bridge') {
                this.shadowGen.addShadowCaster(mesh, false);
              }
            }
          }
        }
      }

      // Immediately free redundant duplicate materials/textures from secondary holes (all bound to Hole 1 shared instances!)
      for (const dupMat of redundantMaterialsToDispose) {
        try {
          dupMat.dispose(true, true);
        } catch {
          // ignore
        }
      }

      // Spawn infinite next-gen Stylized Water plane covering ALL loaded holes seamlessly!
      if (this.hasWaterPlane && waterShoreBounds && !this.stylizedWater) {
        const wb = waterShoreBounds as { minX: number; maxX: number; minZ: number; maxZ: number };
        const wCtrX = (wb.minX + wb.maxX) * 0.5;
        const wCtrZ = (wb.minZ + wb.maxZ) * 0.5;
        this.stylizedWater = createStylizedWater(
          this.scene,
          new Vector3(wCtrX, this.waterLevelY, wCtrZ),
          2800,
          2800,
          this.isMobile ? 22 : 48,
        );
        this.stylizedWater.mesh.computeWorldMatrix(true);
        this.stylizedWater.mesh.refreshBoundingInfo();
        this.stylizedWater.mesh.freezeWorldMatrix();
        this.stylizedWater.mesh.isPickable = true;
        this.pickableSurfaces.push({
          mesh: this.stylizedWater.mesh,
          surface: 'water',
          minX: wb.minX - 240,
          maxX: wb.maxX + 240,
          minZ: wb.minZ - 240,
          maxZ: wb.maxZ + 240,
        });
      }

      // Suspend Babylon's per-mesh material dirty sweep during bulk terrain/prop assignment (30-50% faster startup!)
      this.scene.blockMaterialDirtyMechanism = true;
      try {
      // Bake fast, zero-GC dedicated `courseSeam` vertex attribute across all 7 terrain zones (Hole 1 + Hole 2+)!
      bakeCourseMaterialSeamUV2({
        green: greenMeshes,
        tee_outer: teeOuterMeshes,
        fringe: fringeMeshes,
        rough: roughMeshes,
        bank: bankMeshes,
        bunker: bunkerMeshes,
        bunker_fringe: bunkerFringeMeshes,
      });

      // Build SHARED Parametric Mown Putting Green, Unified Tee Box, 1K Fringe, Stylized Rough Grass, Creek Bank, Bunker & Bunker Lip PBR across ALL holes!
      if (greenMeshes.length > 0) {
        this.greenTurfRig?.dispose();
        this.greenTurfRig = createParametricGreenMaterial(this.scene, greenMeshes, this.greenTurf, 'green');
      }
      if (teeInnerMeshes.length > 0) {
        this.teeInnerTurfRig?.dispose();
        this.teeInnerTurfRig = null;
      }
      if (teeOuterMeshes.length > 0) {
        this.teeOuterTurfRig?.dispose();
        this.teeOuterTurfRig = createParametricGreenMaterial(this.scene, teeOuterMeshes, this.teeOuterTurf, 'tee_outer');
      }
      if (fringeMeshes.length > 0) {
        this.fringeTurfRig?.dispose();
        this.fringeTurfRig = createRealisticFringeMaterial(this.scene, fringeMeshes, this.fringeTurf);
      }
      if (roughMeshes.length > 0) {
        this.roughGrassRig?.dispose();
        this.roughGrassRig = createStylizedRoughGrassMaterial(this.scene, roughMeshes, this.roughGrass);
      }
      if (bankMeshes.length > 0) {
        this.bankMatRig?.dispose();
        this.bankMatRig = createStylizedBankMaterial(this.scene, bankMeshes, this.bankMaterial, this.waterLevelY);
      }
      if (bunkerMeshes.length > 0) {
        this.bunkerSandRig?.dispose();
        this.bunkerSandRig = createStylizedBunkerSandMaterial(this.scene, bunkerMeshes, this.bunkerSand);
      }
      if (bunkerFringeMeshes.length > 0) {
        this.bunkerFringeRig?.dispose();
        this.bunkerFringeRig = createStylizedBunkerFringeMaterial(this.scene, bunkerFringeMeshes, this.bunkerFringe);
      }

      // Attach live organic CourseSeamBlendPlugin across all 7 shared course terrain PBR materials!
      const seamCtrl = createCourseSeamBlendController(this.getSeamPaletteHex());
      seamCtrl.attachMaterial(this.greenTurfRig?.material, 'green');
      seamCtrl.attachMaterial(this.teeOuterTurfRig?.material, 'tee_outer');
      seamCtrl.attachMaterial(this.fringeTurfRig?.material, 'fringe');
      seamCtrl.attachMaterial(this.roughGrassRig?.material, 'rough');
      seamCtrl.attachMaterial(this.bankMatRig?.material, 'bank');
      seamCtrl.attachMaterial(this.bunkerSandRig?.material, 'bunker');
      seamCtrl.attachMaterial(this.bunkerFringeRig?.material, 'bunker_fringe');
      this.seamBlender = seamCtrl;
      } finally {
        this.scene.blockMaterialDirtyMechanism = false;
      }

      // Spawn faceted grey coastal sea rocks & dreamy soft horizon mist veil around the back sea mountains!
      // Expand shoreline foam map bounds so concentric waves ripple cleanly around BOTH Hole 1 & Hole 2 coastlines AND sea rocks!
      const hole1Scan = perHoleScans[0];
      if (this.stylizedWater && waterShoreBounds) {
        const wb = waterShoreBounds as { minX: number; maxX: number; minZ: number; maxZ: number };
        this.coastalSeaScenery?.dispose();
        const approxTee = hole1Scan?.teeBallSource
          ? hole1Scan.teeBallSource.getBoundingInfo().boundingBox.centerWorld.clone()
          : this.teePos;
        const approxPin = hole1Scan?.flagMesh
          ? hole1Scan.flagMesh.getBoundingInfo().boundingBox.centerWorld.clone()
          : this.pinPos;
        this.coastalSeaScenery = createCoastalSeaScenery(
          this.scene,
          approxTee,
          approxPin,
          this.waterLevelY,
          (x, z) => this.sampleLandHeightY(x, z),
        );
        this.distantBirdFlocks?.dispose();
        this.distantBirdFlocks = createDistantBirdFlocks(
          this.scene,
          approxTee,
          approxPin,
          this.waterLevelY,
          this.isMobile,
        );
        const footprints = this.coastalSeaScenery.rockFootprints;
        let sMinX = wb.minX - 55;
        let sMaxX = wb.maxX + 55;
        let sMinZ = wb.minZ - 65;
        let sMaxZ = wb.maxZ + 55;
        for (const r of footprints) {
          sMinX = Math.min(sMinX, r.x - r.radius - 8);
          sMaxX = Math.max(sMaxX, r.x + r.radius + 8);
          sMinZ = Math.min(sMinZ, r.z - r.radius - 8);
          sMaxZ = Math.max(sMaxZ, r.z + r.radius + 8);
        }

        await this.yieldToBrowser();
        if (this.disposed) return;

        const shoreCfg = bakeWaterShoreMap(
          this.scene,
          sMinX,
          sMaxX,
          sMinZ,
          sMaxZ,
          this.waterLevelY,
          (x, z) => {
            let bestY = this.sampleLandHeightY(x, z);
            for (let i = 0; i < footprints.length; i++) {
              const rf = footprints[i];
              const dx = x - rf.x;
              const dz = z - rf.z;
              if (dx * dx + dz * dz <= rf.radius * rf.radius) {
                if (bestY === null || rf.topY > bestY) bestY = rf.topY;
              }
            }
            return bestY;
          },
          this.isMobile ? 96 : 144,
        );
        this.stylizedWater.setShoreMap(shoreCfg);
      }

      // Attach reference-matched Red Golf Cap (parented to mixamorig:Head bone!) + live Player Outfit Color plugin!
      const headBoneNode =
        allTransformNodes.find((n) => n.name === 'mixamorig:Head') ??
        allTransformNodes.find((n) => n.name.toLowerCase().includes('head') && !n.name.toLowerCase().includes('top')) ??
        null;
      this.playerCustomizer?.dispose();
      this.playerCustomizer = createPlayerCustomizer(
        this.scene,
        golferMeshes,
        headBoneNode,
        this.shadowGen,
        this.playerAppearance,
      );

      // Apply calibrated vibrant Pine Trees — Foliage default look (shared automatically across Hole 1, Hole 2 & scattered forest!)
      const styledPineMats = new Set<PBRMaterial>();
      for (const m of allMeshes) {
        if (m.isDisposed() || !(m.material instanceof PBRMaterial)) continue;
        const mLow = (m.material.name ?? '').toLowerCase();
        if (mLow.includes('material.014') && !styledPineMats.has(m.material)) {
          styledPineMats.add(m.material);
          m.material.albedoColor = Color3.FromHexString('#badd5a').toLinearSpace();
          m.material.emissiveColor = Color3.Black();
          m.material.emissiveIntensity = 0.55;
          m.material.roughness = 0.98;
          m.material.metallic = 0.0;
          m.material.specularIntensity = 0.15;
          m.material.environmentIntensity = 0.85;
          m.material.clearCoat.isEnabled = false;
        }
      }

      // Seat tee-box marker logs, 3D tee signs, AND any floating/slope-gapped trees & bushes cleanly into terrain across ALL holes!
      for (const logMesh of teeMarkerLogMeshes) {
        this.groundTeeMarkerLogs(logMesh);
      }
      for (const signMesh of teeSignMeshes) {
        this.groundMeshToTerrain(signMesh, 0.035);
        signMesh.computeWorldMatrix(true);
        const sbb = signMesh.getBoundingInfo().boundingBox;
        this.cameraSolidBoxes.push({
          minX: sbb.minimumWorld.x,
          maxX: sbb.maximumWorld.x,
          minY: sbb.minimumWorld.y,
          maxY: sbb.maximumWorld.y,
          minZ: sbb.minimumWorld.z,
          maxZ: sbb.maximumWorld.z,
        });
      }
      this.groundFloatingTreesToTerrain(allMeshes);

      // Snapshot grounded tee-marker log centers per hole BEFORE hardware instancing replaces duplicate log meshes
      // so multi-log tee boxes (e.g., Hole 2's 2 wooden logs beside the HOLE 2 sign) place the tee dead-center!
      const teeLogCentersByHole = new Map<number, Vector3[]>();
      for (const scan of perHoleScans) {
        const centers: Vector3[] = [];
        for (const lm of scan.teeMarkerLogs) {
          if (lm.isDisposed()) continue;
          lm.computeWorldMatrix(true);
          centers.push(lm.getBoundingInfo().boundingBox.centerWorld.clone());
        }
        teeLogCentersByHole.set(scan.holeDef.number, centers);
      }

      // Hardware GPU Instancing pass: convert repeated static rocks/pines/logs across Hole 1 & Hole 2 into InstancedMeshes!
      this.instanceRepeatedPropMeshes(allMeshes, perHoleScans.map((s) => s.holeMeshes));

      // Index all scene trees, rocks, props, signs & environment meshes (Hole 1 + Hole 2+) for Dev Zone live material editor!
      this.materialInspector.indexSceneMeshes(allMeshes.filter((m) => !m.isDisposed()));

      // Expose read-only dev diagnostic handle on window for visual auditing
      (window as unknown as Record<string, unknown>).__wallaceDebug = {
        scene: this.scene,
        shadowGen: this.shadowGen,
        engine: this,
      };

      // Enforce tight hardware camera frustum culling on ALL static course/environment meshes so off-screen geometry costs 0 GPU!
      for (const mesh of allMeshes) {
        if (mesh.isDisposed() || mesh.skeleton || mesh.getTotalVertices() <= 0) continue;
        const nLow = mesh.name.toLowerCase();
        if (nLow.includes('golf_game_with_characters') || nLow.includes('man_low') || nLow.includes('mixamo') || nLow.includes('golfclub')) {
          continue;
        }
        mesh.alwaysSelectAsActiveMesh = false;
        mesh.cullingStrategy = AbstractMesh.CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY;
        mesh.computeWorldMatrix(true);
        mesh.refreshBoundingInfo({});
        mesh.freezeWorldMatrix();
        mesh.doNotSyncBoundingInfo = true;
      }

      // Locate Armature transform node
      for (const tn of allTransformNodes) {
        if (tn.name.toLowerCase().includes('armature')) {
          armatureNode = tn;
          break;
        }
      }
      if (!armatureNode) {
        for (const m of allMeshes) {
          if (!m.isDisposed() && m.name.toLowerCase().includes('armature')) {
            armatureNode = m;
            break;
          }
        }
      }

      // Compute exact Tee, Pin, Green Pin Bounds & Hardware-Instanced Animated Flagstick for EVERY loaded hole (Hole 1 + Hole 2)!
      for (const scan of perHoleScans) {
        // 1. Per-hole green bounds
        let gMinX = Infinity;
        let gMaxX = -Infinity;
        let gMinZ = Infinity;
        let gMaxZ = -Infinity;
        for (const gm of scan.greenMeshes) {
          gm.computeWorldMatrix(true);
          const bb = gm.getBoundingInfo().boundingBox;
          gMinX = Math.min(gMinX, bb.minimumWorld.x);
          gMaxX = Math.max(gMaxX, bb.maximumWorld.x);
          gMinZ = Math.min(gMinZ, bb.minimumWorld.z);
          gMaxZ = Math.max(gMaxZ, bb.maximumWorld.z);
        }
        const greenBounds =
          Number.isFinite(gMinX) && gMaxX > gMinX && gMaxZ > gMinZ
            ? { minX: gMinX, maxX: gMaxX, minZ: gMinZ, maxZ: gMaxZ }
            : null;

        // 2. Per-hole exact Tee position (Sphere placeholder -> midpoint of Tee Marker Logs -> Tee Box center)
        let hTeePos = new Vector3(0, 0, 0);
        const logCenters = teeLogCentersByHole.get(scan.holeDef.number) ?? [];
        if (scan.teeBallSource && !scan.teeBallSource.isDisposed()) {
          scan.teeBallSource.computeWorldMatrix(true);
          const rawTee = scan.teeBallSource.getBoundingInfo().boundingBox.centerWorld.clone();
          const groundTee = this.sampleTerrain(rawTee.x, rawTee.z, rawTee.y + 4);
          hTeePos = new Vector3(rawTee.x, groundTee.hit ? groundTee.y + BALL_RADIUS_M : rawTee.y, rawTee.z);
        } else if (logCenters.length >= 2) {
          let sx = 0;
          let sy = 0;
          let sz = 0;
          for (const c of logCenters) {
            sx += c.x;
            sy += c.y;
            sz += c.z;
          }
          const tx = sx / logCenters.length;
          const ty = sy / logCenters.length;
          const tz = sz / logCenters.length;
          const groundTee = this.sampleTerrain(tx, tz, ty + 6);
          hTeePos = new Vector3(tx, groundTee.hit ? groundTee.y + BALL_RADIUS_M : ty + BALL_RADIUS_M, tz);
        } else if (scan.teeOuterMeshes.length > 0) {
          let sx = 0;
          let sy = 0;
          let sz = 0;
          for (const tm of scan.teeOuterMeshes) {
            tm.computeWorldMatrix(true);
            const c = tm.getBoundingInfo().boundingBox.centerWorld;
            sx += c.x;
            sy += c.y;
            sz += c.z;
          }
          const tx = sx / scan.teeOuterMeshes.length;
          const ty = sy / scan.teeOuterMeshes.length;
          const tz = sz / scan.teeOuterMeshes.length;
          const groundTee = this.sampleTerrain(tx, tz, ty + 6);
          hTeePos = new Vector3(tx, groundTee.hit ? groundTee.y + BALL_RADIUS_M : ty + BALL_RADIUS_M, tz);
        }

        // 3. Per-hole exact Pin position (GLB Flag placeholder -> center of Green mesh snapped to green surface)
        let hPinPos = new Vector3(-50, -11.4, -117);
        if (scan.flagMesh && !scan.flagMesh.isDisposed()) {
          scan.flagMesh.computeWorldMatrix(true);
          const bb = scan.flagMesh.getBoundingInfo().boundingBox;
          const fx = (bb.minimumWorld.x + bb.maximumWorld.x) * 0.5;
          const fz = (bb.minimumWorld.z + bb.maximumWorld.z) * 0.5;
          const groundPin = this.sampleTerrain(fx, fz, bb.maximumWorld.y + 4);
          hPinPos = new Vector3(fx, groundPin.hit ? groundPin.y : bb.minimumWorld.y, fz);
        } else if (greenBounds) {
          const cx = (greenBounds.minX + greenBounds.maxX) * 0.5;
          const cz = (greenBounds.minZ + greenBounds.maxZ) * 0.5;
          let gPin = this.sampleTerrain(cx, cz, 40);
          if (!gPin.hit || gPin.surface !== 'green') {
            // Spiral search inside green bounds if center falls on a concave edge
            outer: for (let r = 1.5; r <= 10; r += 1.5) {
              for (let a = 0; a < 8; a++) {
                const ang = (a / 8) * Math.PI * 2;
                const probe = this.sampleTerrain(cx + Math.cos(ang) * r, cz + Math.sin(ang) * r, 40);
                if (probe.hit && probe.surface === 'green') {
                  gPin = probe;
                  hPinPos = new Vector3(cx + Math.cos(ang) * r, probe.y, cz + Math.sin(ang) * r);
                  break outer;
                }
              }
            }
          }
          if (gPin.hit && hPinPos.x === -50 && hPinPos.z === -117) {
            hPinPos = new Vector3(cx, gPin.y, cz);
          }
        }

        const flagstick = createAnimatedFlagstick(
          this.scene,
          hPinPos,
          scan.holeDef.number,
          this.shadowGen,
        );
        const distM = Math.round(Math.hypot(hPinPos.x - hTeePos.x, hPinPos.z - hTeePos.z));
        this.holeDistancesByNumber[scan.holeDef.number] = distM;

        this.holeRuntimes.set(scan.holeDef.number, {
          hole: scan.holeDef,
          teePos: hTeePos,
          pinPos: hPinPos.clone(),
          defaultPinPos: hPinPos.clone(),
          greenPinBounds: greenBounds,
          distanceM: distM,
          bunkerMeshes: scan.bunkerMeshes,
          holeMeshes: scan.holeMeshes.filter((m) => !m.isDisposed()),
          flagNode: scan.flagMesh,
          animatedFlagstick: flagstick,
          hazardStakesAndDropZone: null,
          minimapData: null,
        });
      }

      // Activate initial hole (Hole 1) pointers immediately
      const activeRt = this.holeRuntimes.get(initialHole.number) ?? this.holeRuntimes.values().next().value;
      if (activeRt) {
        this.currentHole = activeRt.hole;
        this.teePos = activeRt.teePos.clone();
        this.pinPos = activeRt.pinPos.clone();
        this.greenPinBounds = activeRt.greenPinBounds;
        this.holeDistanceM = activeRt.distanceM;
        this.flagNode = activeRt.flagNode;
        this.flagBasePos = activeRt.pinPos.clone();
        this.animatedFlagstick = activeRt.animatedFlagstick;
      }

      // Yield briefly before hazard stakes/drop zone, pine scatter & contact-shadow raycast bakes
      await this.yieldToBrowser();
      if (this.disposed) return;

      // Build Stylized Low-Poly Red Wooden Hazard Stakes + Drop Zone for the active hole NOW
      // (secondary holes build & cache theirs lazily in ~20ms on first visit for ultra-fast initial load!)
      if (activeRt) {
        this.ensureHoleHazardRig(activeRt);
        this.hazardStakesAndDropZone = activeRt.hazardStakesAndDropZone;
      }

      await this.yieldToBrowser();
      if (this.disposed) return;

      // Scatter lush spatially-chunked ThinInstance pine forest across Hole 1's open hillside
      // (keep Drop Zones & ALL other holes' tees/greens cleanly clear!)
      const pineExclusions: Array<{ x: number; z: number; radius: number }> = [];
      if (this.hazardStakesAndDropZone) {
        pineExclusions.push({
          x: this.hazardStakesAndDropZone.dropZonePos.x,
          z: this.hazardStakesAndDropZone.dropZonePos.z,
          radius: 6.8,
        });
      }
      for (const [num, rt] of this.holeRuntimes) {
        if (num === 1) continue;
        pineExclusions.push({ x: rt.teePos.x, z: rt.teePos.z, radius: 34 });
        pineExclusions.push({ x: rt.pinPos.x, z: rt.pinPos.z, radius: 36 });
      }
      // Build Extra Island Pine Specs for ALL Hole 2 islands:
      //  1) Tee Box Island (`hole_geo_main_01.001`)
      //  2) 1st Landing Island (`hole_geo_main_01.004`)
      //  3) 3rd Bunker/Approach Island (`hole_geo_main_01.003`)
      //  4) Back-of-Green Backdrop (`hole_geo_main_01.002`, strictly behind the putting green!)
      // All pines point mainly upwards (~78% +Y) with subtle (~22%) slope alignment & deeply buried trunks!
      const extraPineIslands: ExtraIslandPineSpec[] = [];
      const hole2Rt = this.holeRuntimes.get(2);
      if (hole2Rt) {
        let teeMinX = Infinity, teeMaxX = -Infinity, teeMinZ = Infinity, teeMaxZ = -Infinity;
        let iMinX = Infinity, iMaxX = -Infinity, iMinZ = Infinity, iMaxZ = -Infinity;
        let bMinX = Infinity, bMaxX = -Infinity, bMinZ = Infinity, bMaxZ = -Infinity;
        let gMinX = Infinity, gMaxX = -Infinity, gMinZ = Infinity, gMaxZ = -Infinity;
        for (const hm of hole2Rt.holeMeshes) {
          if (hm.isDisposed()) continue;
          const nLow = hm.name.toLowerCase();
          // Exclude any Hole 2 boulder footprint from pine placement so pines never clip inside rocks!
          if (nLow.startsWith('object_104')) {
            hm.computeWorldMatrix(true);
            const rbb = hm.getBoundingInfo().boundingBox;
            const rRad = Math.hypot(rbb.maximumWorld.x - rbb.minimumWorld.x, rbb.maximumWorld.z - rbb.minimumWorld.z) * 0.45 + 1.2;
            pineExclusions.push({ x: rbb.centerWorld.x, z: rbb.centerWorld.z, radius: rRad });
          }
          if (nLow.includes('hole_geo_main_01.001')) {
            hm.computeWorldMatrix(true);
            const bb = hm.getBoundingInfo().boundingBox;
            teeMinX = Math.min(teeMinX, bb.minimumWorld.x);
            teeMaxX = Math.max(teeMaxX, bb.maximumWorld.x);
            teeMinZ = Math.min(teeMinZ, bb.minimumWorld.z);
            teeMaxZ = Math.max(teeMaxZ, bb.maximumWorld.z);
          } else if (nLow.includes('hole_geo_main_01.004')) {
            hm.computeWorldMatrix(true);
            const bb = hm.getBoundingInfo().boundingBox;
            iMinX = Math.min(iMinX, bb.minimumWorld.x);
            iMaxX = Math.max(iMaxX, bb.maximumWorld.x);
            iMinZ = Math.min(iMinZ, bb.minimumWorld.z);
            iMaxZ = Math.max(iMaxZ, bb.maximumWorld.z);
          } else if (nLow.includes('hole_geo_main_01.003')) {
            hm.computeWorldMatrix(true);
            const bb = hm.getBoundingInfo().boundingBox;
            bMinX = Math.min(bMinX, bb.minimumWorld.x);
            bMaxX = Math.max(bMaxX, bb.maximumWorld.x);
            bMinZ = Math.min(bMinZ, bb.minimumWorld.z);
            bMaxZ = Math.max(bMaxZ, bb.maximumWorld.z);
          } else if (nLow.includes('hole_geo_main_01.002')) {
            hm.computeWorldMatrix(true);
            const bb = hm.getBoundingInfo().boundingBox;
            gMinX = Math.min(gMinX, bb.minimumWorld.x);
            gMaxX = Math.max(gMaxX, bb.maximumWorld.x);
            gMinZ = Math.min(gMinZ, bb.minimumWorld.z);
            gMaxZ = Math.max(gMaxZ, bb.maximumWorld.z);
          }
        }
        // Keep Hole 2 Tee Box (24m) & Putting Green surface (13.5m) clear while framing outer island edges & back of green!
        for (let ei = 0; ei < pineExclusions.length; ei++) {
          if (Math.hypot(pineExclusions[ei].x - hole2Rt.teePos.x, pineExclusions[ei].z - hole2Rt.teePos.z) < 1) {
            pineExclusions[ei].radius = 24;
          } else if (Math.hypot(pineExclusions[ei].x - hole2Rt.pinPos.x, pineExclusions[ei].z - hole2Rt.pinPos.z) < 1) {
            pineExclusions[ei].radius = 13.5;
          }
        }
        if (Number.isFinite(teeMinX) && teeMaxX > teeMinX && teeMaxZ > teeMinZ) {
          extraPineIslands.push({
            minX: teeMinX + 4,
            maxX: teeMaxX - 4,
            minZ: teeMinZ + 4,
            maxZ: teeMaxZ - 4,
            targetCount: 38,
            corridorStart: hole2Rt.teePos,
            corridorEnd: hole2Rt.pinPos,
            corridorHalfWidthM: 25,
            innerCenterKeepoutFrac: 0.42,
            slopeAlignBlend: 0.22,
            trunkSinkM: 0.9,
            minGroundY: this.waterLevelY + 0.85,
          });
        }
        if (Number.isFinite(iMinX) && iMaxX > iMinX && iMaxZ > iMinZ) {
          extraPineIslands.push({
            minX: iMinX + 4,
            maxX: iMaxX - 4,
            minZ: iMinZ + 4,
            maxZ: iMaxZ - 4,
            targetCount: 44,
            corridorStart: hole2Rt.teePos,
            corridorEnd: hole2Rt.pinPos,
            corridorHalfWidthM: 28,
            innerCenterKeepoutFrac: 0.46,
            slopeAlignBlend: 0.22,
            trunkSinkM: 0.9,
            minGroundY: this.waterLevelY + 0.85,
          });
        }
        // Exclude Hole 2 bunker footprints (+6m lip buffer) so pines NEVER crowd the sand bunkers or middle fairway!
        for (const bm of hole2Rt.bunkerMeshes) {
          if (bm.isDisposed()) continue;
          bm.computeWorldMatrix(true);
          const bbb = bm.getBoundingInfo().boundingBox;
          const bRad = Math.hypot(bbb.maximumWorld.x - bbb.minimumWorld.x, bbb.maximumWorld.z - bbb.minimumWorld.z) * 0.42 + 4.5;
          pineExclusions.push({ x: bbb.centerWorld.x, z: bbb.centerWorld.z, radius: Math.min(20, bRad) });
        }

        // 3rd Island (Bunker / Approach Island): push pines off the middle fairway out onto BOTH the far-left rim
        // AND the right coastal edge (near/past the pink blossom tree) while keeping the middle fairway 100% open!
        if (Number.isFinite(bMinX) && bMaxX > bMinX && bMaxZ > bMinZ) {
          const isl3Center = new Vector3((bMinX + bMaxX) * 0.5, hole2Rt.pinPos.y, (bMinZ + bMaxZ) * 0.5);
          // Far-left outer rim ONLY (past -22m around the hero oak — clears all middle-left pines!)
          extraPineIslands.push({
            minX: bMinX + 2,
            maxX: bMaxX - 2,
            minZ: bMinZ + 2,
            maxZ: bMaxZ - 2,
            targetCount: 8,
            corridorStart: hole2Rt.teePos,
            corridorEnd: hole2Rt.pinPos,
            axisOrigin: isl3Center,
            sideFilter: 'left',
            minSideFromAxisM: 22.0,
            corridorHalfWidthM: 0,
            maxPastEndM: -36,
            probeRadiusM: 0.72,
            slopeAlignBlend: 0.22,
            trunkSinkM: 0.9,
            minGroundY: this.waterLevelY + 0.65,
          });
          // Right outer rim & headland (other side of Island 3 near & along the right edge past the pink blossom tree!)
          extraPineIslands.push({
            minX: bMinX + 2,
            maxX: bMaxX - 2,
            minZ: bMinZ + 2,
            maxZ: bMaxZ - 2,
            targetCount: 16,
            corridorStart: hole2Rt.teePos,
            corridorEnd: hole2Rt.pinPos,
            axisOrigin: isl3Center,
            sideFilter: 'right',
            minSideFromAxisM: 4.5,
            corridorHalfWidthM: 0,
            maxPastEndM: -18,
            probeRadiusM: 0.65,
            slopeAlignBlend: 0.22,
            trunkSinkM: 0.9,
            minGroundY: this.waterLevelY + 0.55,
          });
        }
        // Green Island Back Rim: a scenic cluster of ~6 pines strictly BEHIND the back edge of the putting green!
        if (Number.isFinite(gMinX) && gMaxX > gMinX && gMaxZ > gMinZ) {
          extraPineIslands.push({
            minX: gMinX - 2,
            maxX: gMaxX + 2,
            minZ: gMinZ - 2,
            maxZ: gMaxZ + 2,
            targetCount: 6,
            corridorStart: hole2Rt.teePos,
            corridorEnd: hole2Rt.pinPos,
            corridorHalfWidthM: 0,
            minPastEndM: 14.5,
            probeRadiusM: 0.65,
            heightRangeM: [6.4, 10.6],
            slopeAlignBlend: 0.2,
            trunkSinkM: 0.85,
            minGroundY: this.waterLevelY + 0.45,
          });
        }
      }

      const hole1Rt = this.holeRuntimes.get(1) ?? activeRt;
      this.pineForestScatter?.dispose();
      this.pineForestScatter = createChunkedPineForestScatter(
        this.scene,
        allMeshes.filter((m) => !m.isDisposed()),
        hole1Rt ? hole1Rt.teePos : this.teePos,
        hole1Rt ? hole1Rt.pinPos : this.pinPos,
        this.sampleTerrain,
        this.shadowGen,
        this.isMobile,
        pineExclusions,
        extraPineIslands,
      );

      await this.yieldToBrowser();
      if (this.disposed) return;

      // Bake ultra-fast 1-draw-call GPU grounded contact AO shadows under EVERY tree, scattered pine, bush, rock, log, tee sign & flag across ALL holes!
      this.contactShadows.bakeStaticSceneContacts(
        allMeshes.filter((m) => !m.isDisposed()),
        this.sampleTerrain,
        this.pineForestScatter.treeBases,
      );

      // Stop ALL imported AnimationGroups so we directly evaluate Mixamo bone keyframes frame-by-frame!
      for (const g of allAnimationGroups) {
        g.stop(true);
      }
      if (allAnimationGroups.length > 0) {
        this.mixamoAnim =
          allAnimationGroups.find((g) => g.name.toLowerCase().includes('mixamo')) ??
          allAnimationGroups[0];
        this.scrubGolferToSeconds(MIXAMO_T_ADDRESS);
      }

      // Compute exact Hole 1 Tee -> Pin aim vector from the Blender file so the golfer's default
      // Blender position & rotation are preserved verbatim (and automatically rotates cleanly on Hole 2+!)
      const refTee = hole1Rt ? hole1Rt.teePos : this.teePos;
      const refPin = hole1Rt ? hole1Rt.pinPos : this.pinPos;
      const teeToPin = new Vector3(refPin.x - refTee.x, 0, refPin.z - refTee.z);
      if (teeToPin.lengthSquared() > 1e-4) {
        this.golferNaturalHitDirXZ = teeToPin.normalize();
      }

      if (armatureNode) {
        void golfClubMesh;
        armatureNode.computeWorldMatrix(true);
        const armWorld = armatureNode.getAbsolutePosition().clone();
        this.golferStanceOffsetLocal = new Vector3(
          armWorld.x - refTee.x,
          0,
          armWorld.z - refTee.z,
        );
        this.golferPivot = new TransformNode('golferPivot', this.scene);
        this.golferPivot.position.set(this.teePos.x, this.teePos.y - BALL_RADIUS_M, this.teePos.z);
        this.golferPivot.rotation.set(0, 0, 0);
        this.golferPivot.computeWorldMatrix(true);
        armatureNode.setParent(this.golferPivot);
      }

      await this.yieldToBrowser();
      if (this.disposed) return;

      // Pre-build 3D putting green break grid directly over the active green mesh
      this.greenGrid.rebuild(this.teePos, this.pinPos, this.sampleTerrain, true);

      await this.yieldToBrowser();
      if (this.disposed) return;

      // Build crisp top-down minimap geometry for active hole (other holes build lazily on first select!)
      this.minimapData = this.buildMinimapData();
      if (activeRt) {
        activeRt.minimapData = this.minimapData;
      }

      // Wait for HDRI skybox, all PBR textures, and GPU shaders to finish 100% so ZERO elements pop in!
      this.loadProgress = 96;
      this.loadMessage = 'Loading HDRI sky & compiling shaders...';
      this.pushHudSnapshot(true);

      await this.hdrReadyPromise;
      if (this.disposed) return;
      this.applyLightingSettings();

      // Position menu camera & warm up menu flyby clouds BEFORE warmup renders so 100% of shaders,
      // ThinInstances, CSM shadows & textures finish GPU upload BEHIND the loading screen (zero menu lag!)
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
      this.menuFlybyClouds.update(0.016, this.camera, true);

      await this.waitSceneReadyWithTimeout(12000);
      if (this.disposed) return;
      this.loadProgress = 98;
      this.loadMessage = 'Warming GPU shaders & shadows...';
      this.pushHudSnapshot(true);

      // Render 4 warmup frames across 2 rAF ticks behind the loading screen so the GPU finishes
      // compiling all PBR/cloud/water/shadow programs BEFORE the Main Menu becomes interactive!
      if (!this.contextLost && !this.renderHalted && this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0) {
        this.scene.render();
        this.scene.render();
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
        if (this.disposed) return;
        this.scene.render();
        this.scene.render();
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
        if (this.disposed) return;
      }

      this.loadProgress = 100;
      this.loadMessage = 'Ready!';
      this.pushHudSnapshot(true);

      // Roll fresh randomized alpine wind & reveal the fully-warmed, zero-lag 3D Main Menu!
      // (Secondary holes build & cache cleanly behind their own per-hole preloader on first click so
      //  ZERO background raycast stalls ever hit the Main Menu!)
      this.randomizeWind();
      this.enterMenu();
    } catch (err) {
      if (this.disposed) return;
      this.loadMessage = `Failed to load course GLB: ${err instanceof Error ? err.message : String(err)}`;
      this.pushHudSnapshot(true);
    }
  }

  /**
   * Lazily builds and caches Stylized Red Wooden Hazard Stakes + Animated Dotted Drop Zone for a hole
   * so secondary holes add ZERO ms to initial startup time while having full Rule 17 water-drop gameplay!
   */
  private ensureHoleHazardRig(rt: HoleRuntimeData): void {
    if (rt.hazardStakesAndDropZone) return;
    rt.hazardStakesAndDropZone = createHazardStakesAndDropZone(
      this.scene,
      rt.holeMeshes.filter((m) => !m.isDisposed()),
      rt.bunkerMeshes.filter((m) => !m.isDisposed()),
      rt.teePos,
      rt.pinPos,
      this.waterLevelY,
      this.sampleTerrain,
      (x, z) => this.sampleLandHeightY(x, z),
      this.coastalSeaScenery?.rockFootprints ?? [],
      this.shadowGen,
    );
  }

  /**
   * Hardware GPU Instancing pass for repeated static props (boulders Object_104.*, pines Object_48.*,
   * tee marker logs log_low_*) whose Blender transforms were baked into vertices:
   * fits exact 3D TRS transform via least-squares, verifies < 4cm fidelity, and replaces duplicates with
   * true Babylon hardware InstancedMeshes sharing ONE GPU VBO & ONE shared PBR material!
   */
  private instanceRepeatedPropMeshes(allMeshes: AbstractMesh[], perHoleMeshLists: AbstractMesh[][]): void {
    const groups = new Map<string, Mesh[]>();
    for (const m of allMeshes) {
      if (m.isDisposed() || !(m instanceof Mesh) || m.skeleton || !m.isVisible || !m.isEnabled()) continue;
      if (m.subMeshes && m.subMeshes.length > 1) continue;
      const nLow = m.name.toLowerCase();
      const isCandidate =
        nLow.startsWith('object_104') ||
        nLow.startsWith('object_48') ||
        nLow.includes('log_low');
      if (!isCandidate) continue;
      const vCount = m.getTotalVertices();
      const iCount = m.getTotalIndices();
      if (vCount < 60 || iCount < 60 || !m.material) continue;
      const key = `${m.material.uniqueId}_${vCount}_${iCount}`;
      let list = groups.get(key);
      if (!list) {
        list = [];
        groups.set(key, list);
      }
      list.push(m);
    }

    const solve3x3 = (m: number[], b: number[]): number[] | null => {
      const a00 = m[0], a01 = m[1], a02 = m[2];
      const a10 = m[3], a11 = m[4], a12 = m[5];
      const a20 = m[6], a21 = m[7], a22 = m[8];
      const det =
        a00 * (a11 * a22 - a12 * a21) -
        a01 * (a10 * a22 - a12 * a20) +
        a02 * (a10 * a21 - a11 * a20);
      if (Math.abs(det) < 1e-8) return null;
      const inv = 1 / det;
      return [
        ((a11 * a22 - a12 * a21) * b[0] + (a02 * a21 - a01 * a22) * b[1] + (a01 * a12 - a02 * a11) * b[2]) * inv,
        ((a12 * a20 - a10 * a22) * b[0] + (a00 * a22 - a02 * a20) * b[1] + (a02 * a10 - a00 * a12) * b[2]) * inv,
        ((a10 * a21 - a11 * a20) * b[0] + (a01 * a20 - a00 * a21) * b[1] + (a00 * a11 - a01 * a10) * b[2]) * inv,
      ];
    };

    const shadowRenderList = this.shadowGen?.getShadowMap()?.renderList ?? null;

    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const master = list[0];
      const mPos = master.getVerticesData(VertexBuffer.PositionKind);
      if (!mPos) continue;
      const vCount = mPos.length / 3;
      const stride = Math.max(1, Math.floor(vCount / 72));

      // Compute centered local vertex stats of master
      let mx = 0, my = 0, mz = 0, nSamp = 0;
      const sampleIdx: number[] = [];
      for (let i = 0; i < vCount; i += stride) {
        sampleIdx.push(i);
        mx += mPos[i * 3];
        my += mPos[i * 3 + 1];
        mz += mPos[i * 3 + 2];
        nSamp++;
      }
      if (nSamp < 8) continue;
      mx /= nSamp;
      my /= nSamp;
      mz /= nSamp;

      const uTu = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (const i of sampleIdx) {
        const ux = mPos[i * 3] - mx;
        const uy = mPos[i * 3 + 1] - my;
        const uz = mPos[i * 3 + 2] - mz;
        uTu[0] += ux * ux; uTu[1] += ux * uy; uTu[2] += ux * uz;
        uTu[3] += uy * ux; uTu[4] += uy * uy; uTu[5] += uy * uz;
        uTu[6] += uz * ux; uTu[7] += uz * uy; uTu[8] += uz * uz;
      }

      for (let k = 1; k < list.length; k++) {
        const cand = list[k];
        const cPos = cand.getVerticesData(VertexBuffer.PositionKind);
        if (!cPos || cPos.length !== mPos.length) continue;
        cand.computeWorldMatrix(true);
        const cWm = cand.getWorldMatrix();

        // Compute world vertices of candidate at sampled indices
        const wPts: Vector3[] = new Array(nSamp);
        let pxMean = 0, pyMean = 0, pzMean = 0;
        const tmp = Vector3.Zero();
        for (let s = 0; s < nSamp; s++) {
          const i = sampleIdx[s];
          tmp.set(cPos[i * 3], cPos[i * 3 + 1], cPos[i * 3 + 2]);
          const wp = Vector3.TransformCoordinates(tmp, cWm);
          wPts[s] = wp;
          pxMean += wp.x;
          pyMean += wp.y;
          pzMean += wp.z;
        }
        pxMean /= nSamp;
        pyMean /= nSamp;
        pzMean /= nSamp;

        const rhsX = [0, 0, 0];
        const rhsY = [0, 0, 0];
        const rhsZ = [0, 0, 0];
        for (let s = 0; s < nSamp; s++) {
          const i = sampleIdx[s];
          const ux = mPos[i * 3] - mx;
          const uy = mPos[i * 3 + 1] - my;
          const uz = mPos[i * 3 + 2] - mz;
          const px = wPts[s].x - pxMean;
          const py = wPts[s].y - pyMean;
          const pz = wPts[s].z - pzMean;
          rhsX[0] += ux * px; rhsX[1] += uy * px; rhsX[2] += uz * px;
          rhsY[0] += ux * py; rhsY[1] += uy * py; rhsY[2] += uz * py;
          rhsZ[0] += ux * pz; rhsZ[1] += uy * pz; rhsZ[2] += uz * pz;
        }

        const rX = solve3x3(uTu, rhsX);
        const rY = solve3x3(uTu, rhsY);
        const rZ = solve3x3(uTu, rhsZ);
        if (!rX || !rY || !rZ) continue;

        // Reject reflected/negative-determinant transforms so backface culling never inverts!
        const detA =
          rX[0] * (rY[1] * rZ[2] - rY[2] * rZ[1]) -
          rX[1] * (rY[0] * rZ[2] - rY[2] * rZ[0]) +
          rX[2] * (rY[0] * rZ[1] - rY[1] * rZ[0]);
        if (detA <= 1e-4) continue;

        const tx = pxMean - (rX[0] * mx + rX[1] * my + rX[2] * mz);
        const ty = pyMean - (rY[0] * mx + rY[1] * my + rY[2] * mz);
        const tz = pzMean - (rZ[0] * mx + rZ[1] * my + rZ[2] * mz);

        // Babylon row-vector matrix: [ux, uy, uz, 1] * M = [px, py, pz, 1]
        const fitMat = Matrix.FromValues(
          rX[0], rY[0], rZ[0], 0,
          rX[1], rY[1], rZ[1], 0,
          rX[2], rY[2], rZ[2], 0,
          tx, ty, tz, 1,
        );
        const scl = Vector3.Zero();
        const rot = new Quaternion();
        const trs = Vector3.Zero();
        if (!fitMat.decompose(scl, rot, trs)) continue;
        if (scl.x <= 0.01 || scl.y <= 0.01 || scl.z <= 0.01) continue;

        const composed = Matrix.Compose(scl, rot, trs);
        let maxErrSq = 0;
        for (let s = 0; s < nSamp; s++) {
          const i = sampleIdx[s];
          tmp.set(mPos[i * 3], mPos[i * 3 + 1], mPos[i * 3 + 2]);
          const pred = Vector3.TransformCoordinates(tmp, composed);
          const dx = pred.x - wPts[s].x;
          const dy = pred.y - wPts[s].y;
          const dz = pred.z - wPts[s].z;
          const eSq = dx * dx + dy * dy + dz * dz;
          if (eSq > maxErrSq) maxErrSq = eSq;
        }
        // Only instance when pure TRS reproduces Blender geometry to within 4cm!
        if (maxErrSq > 0.04 * 0.04) continue;

        const inst = master.createInstance(`${cand.name}_inst`);
        inst.position.copyFrom(trs);
        inst.rotationQuaternion = rot;
        inst.scaling.copyFrom(scl);
        inst.receiveShadows = cand.receiveShadows;
        inst.isPickable = cand.isPickable;
        inst.cullingStrategy = AbstractMesh.CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY;
        inst.computeWorldMatrix(true);
        inst.refreshBoundingInfo({});
        inst.freezeWorldMatrix();
        inst.doNotSyncBoundingInfo = true;

        // Swap all runtime physics/shadow/occluder references cleanly to the hardware InstancedMesh!
        if (shadowRenderList) {
          const sIdx = shadowRenderList.indexOf(cand);
          if (sIdx >= 0) shadowRenderList[sIdx] = inst;
        }
        for (const ps of this.pickableSurfaces) {
          if (ps.mesh === cand) ps.mesh = inst;
        }
        for (const tc of this.treeMeshColliders) {
          if (tc.mesh === cand) tc.mesh = inst;
        }
        for (const oc of this.occludableProps) {
          if (oc.mesh === cand) oc.mesh = inst;
        }
        const aIdx = allMeshes.indexOf(cand);
        if (aIdx >= 0) allMeshes[aIdx] = inst;
        for (const hl of perHoleMeshLists) {
          const hIdx = hl.indexOf(cand);
          if (hIdx >= 0) hl[hIdx] = inst;
        }

        cand.dispose(false, false);
      }
    }
  }

  /**
   * Matches Blender's vibrant palette cleanly on tee box, rough, and creek banks with zero
   * bump-tangent or planar-UV shading stripe artifacts!
   */
  private upgradeProceduralCourseMaterial(mesh: AbstractMesh, matNameRaw: string): void {
    const m = matNameRaw.toLowerCase();
    const BLENDER_PALETTE: Record<string, { hex: string; rough: number }> = {
      'banks.001': { hex: '#c77c48', rough: 0.92 },
      tee_box_inner: { hex: '#c4ba2e', rough: 0.9 },
      tee_box_outer: { hex: '#9ec226', rough: 0.92 },
      rough: { hex: '#76a31d', rough: 0.95 },
    };

    const entry =
      BLENDER_PALETTE[m] ??
      (m.includes('banks') ? BLENDER_PALETTE['banks.001'] : undefined);
    if (!entry) return;

    const mat = new PBRMaterial(`wallaceBlenderMat_${m}`, this.scene);
    mat.albedoColor = Color3.FromHexString(entry.hex);
    mat.metallic = 0.0;
    mat.roughness = Math.max(0.95, entry.rough);
    mat.specularIntensity = 0.08;
    mat.environmentIntensity = 0.22;
    // Standard front-facing culling on grass surfaces prevents any grazing shadow-acne or backface artifacts (two-sided on banks only!)
    const isBank = m.includes('banks');
    mat.backFaceCulling = !isBank;
    mat.twoSidedLighting = isBank;

    mesh.material = mat;
  }

  /**
   * Individually grounds both the left & right tee-box marker log clusters inside `log_low_Material.001_0`
   * directly onto the real sampled tee-box grass height so neither log floats above the ground!
   */
  private groundTeeMarkerLogs(mesh: AbstractMesh): void {
    const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
    if (!pos || pos.length < 6) {
      mesh.freezeWorldMatrix();
      return;
    }
    // Single individual tee marker log (e.g. Hole 2's 197-vert log_low_Material.001_0.001/.002):
    // ground the entire log solidly as one piece instead of splitting across local X=0!
    const vertCount = pos.length / 3;
    if (vertCount < 280) {
      this.groundMeshToTerrain(mesh, 0.025);
      return;
    }
    if (mesh instanceof Mesh) {
      mesh.makeGeometryUnique();
    }
    mesh.computeWorldMatrix(true);
    const wm = mesh.getWorldMatrix();
    if (Math.abs(wm.determinant()) <= 1e-8) {
      mesh.freezeWorldMatrix();
      return;
    }
    const invWm = wm.clone().invert();

    const wPts: Vector3[] = new Array(vertCount);
    const clusters = [
      { indices: [] as number[], sumX: 0, sumZ: 0, minY: Number.POSITIVE_INFINITY },
      { indices: [] as number[], sumX: 0, sumZ: 0, minY: Number.POSITIVE_INFINITY },
    ];

    for (let i = 0; i < vertCount; i++) {
      const lx = pos[i * 3];
      const ly = pos[i * 3 + 1];
      const lz = pos[i * 3 + 2];
      const wp = Vector3.TransformCoordinates(new Vector3(lx, ly, lz), wm);
      wPts[i] = wp;
      const c = clusters[lx < 0 ? 0 : 1];
      c.indices.push(i);
      c.sumX += wp.x;
      c.sumZ += wp.z;
      if (wp.y < c.minY) c.minY = wp.y;
    }

    const updated = new Float32Array(pos);
    for (const c of clusters) {
      if (c.indices.length === 0) continue;
      const cx = c.sumX / c.indices.length;
      const cz = c.sumZ / c.indices.length;
      const ground = this.sampleTerrain(cx, cz, c.minY + 6);
      if (!ground.hit) continue;
      // Nestle each log 2.5cm solidly into the tee box turf so it rests firmly on the ground!
      const targetMinY = ground.y - 0.025;
      const deltaY = targetMinY - c.minY;
      for (const idx of c.indices) {
        const shiftedWorld = new Vector3(wPts[idx].x, wPts[idx].y + deltaY, wPts[idx].z);
        const shiftedLocal = Vector3.TransformCoordinates(shiftedWorld, invWm);
        updated[idx * 3] = shiftedLocal.x;
        updated[idx * 3 + 1] = shiftedLocal.y;
        updated[idx * 3 + 2] = shiftedLocal.z;
      }
    }

    mesh.setVerticesData(VertexBuffer.PositionKind, updated, false);
    mesh.refreshBoundingInfo({});
    mesh.computeWorldMatrix(true);
    mesh.freezeWorldMatrix();
  }

  /**
   * Grounds a 3D prop mesh (such as the HOLE 7 letters) solidly onto the real sampled terrain
   * underneath its footprint so ZERO letters float above the tee box grass!
   */
  private groundMeshToTerrain(mesh: AbstractMesh, sinkMeters = 0.03): void {
    const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
    if (!pos || pos.length < 6) {
      mesh.freezeWorldMatrix();
      return;
    }
    if (mesh instanceof Mesh) {
      mesh.makeGeometryUnique();
    }
    mesh.computeWorldMatrix(true);
    const wm = mesh.getWorldMatrix();
    if (Math.abs(wm.determinant()) <= 1e-8) {
      mesh.freezeWorldMatrix();
      return;
    }
    const invWm = wm.clone().invert();
    const vertCount = pos.length / 3;
    let sumX = 0;
    let sumZ = 0;
    let minY = Number.POSITIVE_INFINITY;
    const wPts: Vector3[] = new Array(vertCount);
    for (let i = 0; i < vertCount; i++) {
      const wp = Vector3.TransformCoordinates(new Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), wm);
      wPts[i] = wp;
      sumX += wp.x;
      sumZ += wp.z;
      if (wp.y < minY) minY = wp.y;
    }
    const cx = sumX / vertCount;
    const cz = sumZ / vertCount;
    // Sample centroid + left/right corners of the sign footprint & seat cleanly on the lowest supporting terrain!
    const bb = mesh.getBoundingInfo().boundingBox;
    const probes = [
      this.sampleTerrain(cx, cz, minY + 8),
      this.sampleTerrain(bb.minimumWorld.x + 0.15, cz, minY + 8),
      this.sampleTerrain(bb.maximumWorld.x - 0.15, cz, minY + 8),
    ].filter((s) => s.hit && s.surface !== 'water');
    if (probes.length === 0) {
      mesh.freezeWorldMatrix();
      return;
    }
    const groundY = Math.min(...probes.map((p) => p.y));
    const deltaY = groundY - sinkMeters - minY;
    const updated = new Float32Array(pos);
    for (let i = 0; i < vertCount; i++) {
      const shiftedLocal = Vector3.TransformCoordinates(
        new Vector3(wPts[i].x, wPts[i].y + deltaY, wPts[i].z),
        invWm,
      );
      updated[i * 3] = shiftedLocal.x;
      updated[i * 3 + 1] = shiftedLocal.y;
      updated[i * 3 + 2] = shiftedLocal.z;
    }
    mesh.setVerticesData(VertexBuffer.PositionKind, updated, false);
    mesh.refreshBoundingInfo({});
    mesh.computeWorldMatrix(true);
    mesh.freezeWorldMatrix();
  }

  /**
   * Ensures EVERY individual tree (including Hero Oak `Tree 2` on sloped ground left of tee box,
   * pines, canopy trees, and blossom trees) penetrates solidly into the terrain beneath its trunk
   * footprint so ZERO tree trunks ever float above downhill grass slopes!
   */
  private groundFloatingTreesToTerrain(meshes: AbstractMesh[]): void {
    const isTreeTrunkMat = (matLower: string) =>
      matLower.includes('material tree 2') ||
      matLower.includes('material.013') ||
      matLower.includes('material.016') ||
      matLower.includes('material.003');

    // Group sibling tree primitives (trunk + canopy + birdhouse) by their shared TransformNode parent!
    const treeGroups = new Map<TransformNode, { trunkMeshes: AbstractMesh[]; allMeshes: AbstractMesh[] }>();
    for (const mesh of meshes) {
      if (!mesh.isVisible || !mesh.isEnabled() || mesh.getTotalVertices() <= 0) continue;
      const parentNode = mesh.parent;
      if (!(parentNode instanceof TransformNode) || parentNode.name === '__root__') continue;
      let grp = treeGroups.get(parentNode);
      if (!grp) {
        grp = { trunkMeshes: [], allMeshes: [] };
        treeGroups.set(parentNode, grp);
      }
      grp.allMeshes.push(mesh);
      const matLower = (mesh.material?.name ?? '').toLowerCase();
      if (isTreeTrunkMat(matLower)) {
        grp.trunkMeshes.push(mesh);
      }
    }

    for (const [node, grp] of treeGroups) {
      if (grp.trunkMeshes.length === 0) continue;

      // Measure trunk world-space base centroid (lowest 15% of trunk vertices) and lowest Y!
      let trunkMinY = Number.POSITIVE_INFINITY;
      let trunkMaxY = Number.NEGATIVE_INFINITY;
      const trunkPts: Vector3[] = [];
      for (const tm of grp.trunkMeshes) {
        tm.computeWorldMatrix(true);
        const pos = tm.getVerticesData(VertexBuffer.PositionKind);
        if (!pos || pos.length < 9) continue;
        const wm = tm.getWorldMatrix();
        for (let i = 0; i < pos.length; i += 3) {
          const wp = Vector3.TransformCoordinates(new Vector3(pos[i], pos[i + 1], pos[i + 2]), wm);
          trunkPts.push(wp);
          if (wp.y < trunkMinY) trunkMinY = wp.y;
          if (wp.y > trunkMaxY) trunkMaxY = wp.y;
        }
      }
      if (trunkPts.length === 0 || !Number.isFinite(trunkMinY)) continue;

      const baseCutoffY = trunkMinY + Math.max(0.35, (trunkMaxY - trunkMinY) * 0.14);
      let baseSumX = 0;
      let baseSumZ = 0;
      let baseMinX = Number.POSITIVE_INFINITY;
      let baseMaxX = Number.NEGATIVE_INFINITY;
      let baseMinZ = Number.POSITIVE_INFINITY;
      let baseMaxZ = Number.NEGATIVE_INFINITY;
      let baseCount = 0;
      for (const wp of trunkPts) {
        if (wp.y <= baseCutoffY) {
          baseSumX += wp.x;
          baseSumZ += wp.z;
          if (wp.x < baseMinX) baseMinX = wp.x;
          if (wp.x > baseMaxX) baseMaxX = wp.x;
          if (wp.z < baseMinZ) baseMinZ = wp.z;
          if (wp.z > baseMaxZ) baseMaxZ = wp.z;
          baseCount++;
        }
      }
      if (baseCount === 0) continue;

      // Skip any mega-merged multi-tree cluster (> 6m wide trunk base)
      const baseSpanX = baseMaxX - baseMinX;
      const baseSpanZ = baseMaxZ - baseMinZ;
      if (baseSpanX > 6.0 || baseSpanZ > 6.0) continue;

      const cx = baseSumX / baseCount;
      const cz = baseSumZ / baseCount;
      const probeR = Math.max(0.35, Math.min(1.2, Math.max(baseSpanX, baseSpanZ) * 0.52));

      // Sample center + 4 compass points around trunk base to find the lowest downhill slope!
      const probes = [
        this.sampleTerrain(cx, cz, trunkMinY + 6),
        this.sampleTerrain(cx + probeR, cz, trunkMinY + 6),
        this.sampleTerrain(cx - probeR, cz, trunkMinY + 6),
        this.sampleTerrain(cx, cz + probeR, trunkMinY + 6),
        this.sampleTerrain(cx, cz - probeR, trunkMinY + 6),
      ].filter((s) => s.hit && s.surface !== 'water');

      if (probes.length === 0) continue;
      const lowestGroundY = Math.min(...probes.map((p) => p.y));

      // Require every tree trunk base to penetrate cleanly at least 55cm below the lowest downhill ground slope!
      const desiredPenetration = 0.55;
      const targetMinY = lowestGroundY - desiredPenetration;
      const deltaWorldY = targetMinY - trunkMinY;
      // Only sink trees that are floating or barely kissing the ground (never pull deeply buried trees upward!)
      if (deltaWorldY >= -0.01 || deltaWorldY < -4.5) continue;

      // Apply exact world-Y shift in the parent node's local coordinate frame (preserves scale/rotation/children!)
      node.unfreezeWorldMatrix();
      for (const m of grp.allMeshes) m.unfreezeWorldMatrix();
      if (node.parent) {
        node.parent.computeWorldMatrix(true);
        const parentWm = node.parent.getWorldMatrix();
        if (Math.abs(parentWm.determinant()) > 1e-8) {
          const invParent = parentWm.clone().invert();
          const localDelta = Vector3.TransformNormal(new Vector3(0, deltaWorldY, 0), invParent);
          node.position.addInPlace(localDelta);
        }
      } else {
        node.position.y += deltaWorldY;
      }
      node.computeWorldMatrix(true);
      for (const m of grp.allMeshes) {
        m.computeWorldMatrix(true);
        m.refreshBoundingInfo({});
      }

      // Sync cached sightline occluder bounds for moved meshes
      for (const occ of this.occludableProps) {
        if (grp.allMeshes.includes(occ.mesh)) {
          occ.center.y += deltaWorldY;
          occ.minY += deltaWorldY;
          occ.maxY += deltaWorldY;
        }
      }
    }

    // Also ground every individual bush, shrub, grass tuft, tree stump & fallen log so NONE float on slopes!
    const isGroundPropMat = (matLower: string) =>
      matLower.includes('material.027') ||
      matLower.includes('material.033') ||
      matLower.includes('material.052') ||
      matLower.includes('material.017') ||
      matLower.includes('material.005') ||
      matLower.includes('material.081');

    for (const mesh of meshes) {
      if (!mesh.isVisible || !mesh.isEnabled() || mesh.getTotalVertices() < 6) continue;
      const matLower = (mesh.material?.name ?? '').toLowerCase();
      if (!isGroundPropMat(matLower)) continue;

      mesh.computeWorldMatrix(true);
      const bb = mesh.getBoundingInfo().boundingBox;
      const spanX = bb.maximumWorld.x - bb.minimumWorld.x;
      const spanZ = bb.maximumWorld.z - bb.minimumWorld.z;
      if (spanX > 8.0 || spanZ > 8.0) continue;

      const cx = bb.centerWorld.x;
      const cz = bb.centerWorld.z;
      const minY = bb.minimumWorld.y;
      const rX = Math.max(0.2, spanX * 0.38);
      const rZ = Math.max(0.2, spanZ * 0.38);

      const probes = [
        this.sampleTerrain(cx, cz, minY + 5),
        this.sampleTerrain(cx + rX, cz, minY + 5),
        this.sampleTerrain(cx - rX, cz, minY + 5),
        this.sampleTerrain(cx, cz + rZ, minY + 5),
        this.sampleTerrain(cx, cz - rZ, minY + 5),
      ].filter((s) => s.hit && s.surface !== 'water');

      if (probes.length === 0) continue;
      const lowestGroundY = Math.min(...probes.map((p) => p.y));
      // Sink bushes/shrubs/stumps slightly into downhill terrain so they sit firmly grounded (zero hover!)
      const sinkM = matLower.includes('material.017') ? 0.08 : 0.16;
      const deltaWorldY = lowestGroundY - sinkM - minY;
      if (deltaWorldY >= -0.015 || deltaWorldY < -3.0) continue;

      mesh.unfreezeWorldMatrix();
      if (mesh.parent) {
        mesh.parent.computeWorldMatrix(true);
        const parentWm = mesh.parent.getWorldMatrix();
        if (Math.abs(parentWm.determinant()) > 1e-8) {
          const invParent = parentWm.clone().invert();
          const localDelta = Vector3.TransformNormal(new Vector3(0, deltaWorldY, 0), invParent);
          mesh.position.addInPlace(localDelta);
        }
      } else {
        mesh.position.y += deltaWorldY;
      }
      mesh.computeWorldMatrix(true);
      mesh.refreshBoundingInfo({});

      for (const occ of this.occludableProps) {
        if (occ.mesh === mesh) {
          occ.center.y += deltaWorldY;
          occ.minY += deltaWorldY;
          occ.maxY += deltaWorldY;
        }
      }
    }
  }

  /**
   * Samples ONLY solid land/banks/boulders (skipping water & bridge) to bake accurate creek shoreline foam!
   */
  private sampleLandHeightY(x: number, z: number): number | null {
    const ray = this.scratchRay;
    ray.origin.set(x, 35, z);
    ray.direction.set(0, -1, 0);
    ray.length = 120;

    let bestDist = Infinity;
    let bestY: number | null = null;
    for (let i = 0; i < this.pickableSurfaces.length; i++) {
      const entry = this.pickableSurfaces[i];
      if (entry.surface === 'water' || entry.surface === 'bridge') continue;
      if (x < entry.minX || x > entry.maxX || z < entry.minZ || z > entry.maxZ) continue;
      const info = ray.intersectsMesh(entry.mesh, false);
      if (info.hit && info.pickedPoint && info.distance < bestDist) {
        bestDist = info.distance;
        bestY = info.pickedPoint.y;
      }
    }
    return bestY;
  }

  private buildMinimapData(): MinimapData {
    return this.buildMinimapDataForHole(this.teePos, this.pinPos);
  }

  private buildMinimapDataForHole(teePt: Vector3, pinPt: Vector3): MinimapData {
    // Cover the ENTIRE circular minimap radius (including the surrounding deep blue ocean & coastline!)
    const holeLen = Math.max(40, Math.hypot(pinPt.x - teePt.x, pinPt.z - teePt.z));
    const halfSpan = holeLen * 0.84;
    const midX = (teePt.x + pinPt.x) * 0.5;
    const midZ = (teePt.z + pinPt.z) * 0.5;
    const minX = midX - halfSpan;
    const maxX = midX + halfSpan;
    const minZ = midZ - halfSpan;
    const maxZ = midZ + halfSpan;
    const gridSize = this.isMobile ? 56 : 72;
    const cells: SurfaceType[] = new Array(gridSize * gridSize);

    for (let iz = 0; iz < gridSize; iz++) {
      const vz = iz / (gridSize - 1);
      const z = minZ + vz * (maxZ - minZ);
      for (let ix = 0; ix < gridSize; ix++) {
        const vx = ix / (gridSize - 1);
        const x = minX + vx * (maxX - minX);
        const s = this.sampleTerrain(x, z, 40);
        // Any point outside land geometry is open ocean water!
        cells[iz * gridSize + ix] = s.hit ? s.surface : 'water';
      }
    }

    const trees: MinimapTreeMarker[] = [...this.glbTreeMinimapMarkers];
    if (this.pineForestScatter) {
      for (const tb of this.pineForestScatter.treeBases) {
        trees.push({
          x: tb.x,
          z: tb.z,
          r: Math.max(1.3, Math.min(3.4, tb.radius * 0.95)),
          kind: 'pine',
        });
      }
    }

    const coastalRocks =
      this.coastalSeaScenery?.rockFootprints.map((rf) => ({
        x: rf.x,
        z: rf.z,
        r: rf.radius,
      })) ?? [];

    return {
      gridSize,
      cells,
      minX,
      maxX,
      minZ,
      maxZ,
      teePos: { x: teePt.x, z: teePt.z },
      pinPos: { x: pinPt.x, z: pinPt.z },
      trees,
      coastalRocks,
    };
  }

  /**
   * High-accuracy, zero-overhead 3D tree collision tester:
   *  - Exact swept mesh triangle intersection on ALL GLB tree trunks & leafy canopies (trees on the green, blossom tree, pines!)
   *  - Exact tapered trunk cylinder & stepped foliage cone on scattered hillside pines!
   */
  private testTreeCollision = (prevPos: Vector3, nextPos: Vector3): TreeCollisionHit | null => {
    const segX = nextPos.x - prevPos.x;
    const segY = nextPos.y - prevPos.y;
    const segZ = nextPos.z - prevPos.z;
    const segLen = Math.hypot(segX, segY, segZ);
    if (segLen < 1e-4) return null;

    const minSegX = Math.min(prevPos.x, nextPos.x) - BALL_RADIUS_M;
    const maxSegX = Math.max(prevPos.x, nextPos.x) + BALL_RADIUS_M;
    const minSegY = Math.min(prevPos.y, nextPos.y) - BALL_RADIUS_M;
    const maxSegY = Math.max(prevPos.y, nextPos.y) + BALL_RADIUS_M;
    const minSegZ = Math.min(prevPos.z, nextPos.z) - BALL_RADIUS_M;
    const maxSegZ = Math.max(prevPos.z, nextPos.z) + BALL_RADIUS_M;

    const invLen = 1 / segLen;
    const dirX = segX * invLen;
    const dirY = segY * invLen;
    const dirZ = segZ * invLen;
    const ray = this.scratchTreeRay;
    ray.origin.copyFrom(prevPos);
    ray.direction.set(dirX, dirY, dirZ);
    ray.length = segLen + BALL_RADIUS_M + 0.04;

    // 1. Check exact GLB tree trunks FIRST (solid hardwood priority over surrounding leaves!)
    let bestHit: TreeCollisionHit | null = null;
    let bestDist = Infinity;

    for (let pass = 0; pass < 2; pass++) {
      const targetKind = pass === 0 ? 'trunk' : 'leaves';
      for (let i = 0; i < this.treeMeshColliders.length; i++) {
        const tc = this.treeMeshColliders[i];
        if (tc.kind !== targetKind) continue;
        // Fast O(1) AABB reject skips 99.9% of meshes!
        if (
          maxSegX < tc.minX || minSegX > tc.maxX ||
          maxSegY < tc.minY || minSegY > tc.maxY ||
          maxSegZ < tc.minZ || minSegZ > tc.maxZ
        ) {
          continue;
        }
        const info = ray.intersectsMesh(tc.mesh, false);
        if (info.hit && info.pickedPoint && info.distance < bestDist) {
          bestDist = info.distance;
          let n = info.getNormal(true, true);
          if (!n || n.lengthSquared() < 0.01) {
            n = new Vector3(-dirX, -dirY, -dirZ);
          } else if (n.x * dirX + n.y * dirY + n.z * dirZ > 0) {
            // Ensure outward normal always opposes incoming ball velocity!
            n = n.scale(-1);
          }
          bestHit = { kind: targetKind, point: info.pickedPoint.clone(), normal: n.normalize() };
        }
      }
      if (bestHit) return bestHit;
    }

    // 2. Check scattered hillside ThinInstance pines (exact tapered trunk cylinder + conical pine foliage!)
    if (this.pineForestScatter) {
      const bases = this.pineForestScatter.treeBases;
      for (let i = 0; i < bases.length; i++) {
        const tb = bases[i];
        const maxR = tb.radius * 1.15;
        const dx = nextPos.x - tb.x;
        const dz = nextPos.z - tb.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > maxR * maxR) continue;

        const estH = tb.radius * 3.8;
        const relY = nextPos.y - tb.refY;
        if (relY < -0.2 || relY > estH) continue;

        const distXZ = Math.sqrt(dSq);
        const trunkR = Math.max(0.18, tb.radius * 0.14);
        // Solid wood trunk cylinder from ground up to 42% of pine height
        if (relY <= estH * 0.42 && distXZ <= trunkR + BALL_RADIUS_M) {
          const nx = distXZ > 1e-4 ? dx / distXZ : -dirX;
          const nz = distXZ > 1e-4 ? dz / distXZ : -dirZ;
          return {
            kind: 'trunk',
            point: new Vector3(tb.x + nx * trunkR, nextPos.y, tb.z + nz * trunkR),
            normal: new Vector3(nx, 0, nz).normalize(),
          };
        }
        // Tapered coniferous pine foliage cone from 22% to 98% of pine height
        if (relY >= estH * 0.22) {
          const coneT = (relY - estH * 0.22) / (estH * 0.78);
          const coneR = tb.radius * (1.0 - coneT * 0.88);
          if (distXZ <= coneR + BALL_RADIUS_M) {
            const nx = distXZ > 1e-4 ? dx / distXZ : -dirX;
            const nz = distXZ > 1e-4 ? dz / distXZ : -dirZ;
            return {
              kind: 'leaves',
              point: nextPos.clone(),
              normal: new Vector3(nx, 0.2, nz).normalize(),
            };
          }
        }
      }
    }

    return null;
  };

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

    // Waterline guarantee: if terrain at (x,z) sits below the creek waterline, it is always water (never bounces on submerged creek bed!)
    if (hitAny && this.hasWaterPlane && bestSurface !== 'water' && bestSurface !== 'bridge' && bestY <= this.waterLevelY + 0.04) {
      bestSurface = 'water';
      bestY = this.waterLevelY;
      bestNormal = Vector3.Up();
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
    this.turfImpactFx.clearDivots();
    this.banner = null;
    this.lastShotQuality = null;
    this.greenGrid.setVisible(false, true);
    this.greenGrid.setBeadsVisible(false, true);
    this.greenGridAutoShownThisShot = false;
    this.directionArrowRoot.setEnabled(false);
    this.heightArrowRoot.setEnabled(false);
    if (this.aimPreviewLines) this.aimPreviewLines.isVisible = false;
    this.landingRing.isVisible = false;

    const toPin = new Vector3(this.pinPos.x - this.teePos.x, 0, this.pinPos.z - this.teePos.z);
    if (toPin.lengthSquared() > 0.05) this.aimDirXZ = toPin.normalize();
    this.golfBallMesh.position.copyFrom(this.teePos);
    this.golfBallMesh.scaling.setAll(1);
    const gMenu = this.sampleTerrain(this.teePos.x, this.teePos.z, this.teePos.y + 4);
    this.currentBallGroundY = gMenu.hit ? gMenu.y : this.teePos.y - BALL_RADIUS_M;
    this.currentBallNormal = gMenu.hit && gMenu.normal.lengthSquared() > 0.1 ? gMenu.normal.normalize() : Vector3.Up();
    this.contactShadows.updateBallContactShadow(this.teePos, this.currentBallGroundY, this.currentBallNormal, true);
    this.alignGolferToBallAndAim(true);
    this.scrubGolferToSeconds(MIXAMO_T_ADDRESS);

    const wasPlaying = this.phase !== 'loading' && this.phase !== 'menu';
    this.phase = 'menu';
    if (wasPlaying) {
      golfAudio.playCameraZoom('out');
    }
    this.pushHudSnapshot(true);
  }

  /**
   * Generates a fresh realistic alpine breeze (1.2 – 8.6 m/s, full 360° compass heading)
   * every time the hole is played so no two rounds play identically!
   */
  /**
   * Generates realistic, playable alpine golf wind conditions (mostly calm to gentle 0.0–3.4 m/s,
   * occasionally up to a moderate 4.8 m/s breeze — no overly drastic gale fluctuations).
   */
  public randomizeWind(notify = false): void {
    const r = Math.random();
    let spd: number;
    if (r < 0.2) {
      // Calm / whisper conditions (0.0 – 1.2 m/s)
      spd = Math.random() * 1.2;
    } else if (r < 0.8) {
      // Classic gentle tournament breeze (1.2 – 3.4 m/s)
      spd = 1.2 + Math.random() * 2.2;
    } else {
      // Moderate tactical breeze (3.4 – 4.8 m/s)
      spd = 3.4 + Math.random() * 1.4;
    }
    this.windSpeedMs = Math.round(spd * 10) / 10;
    this.windDirDeg = Math.floor(Math.random() * 360);
    golfAudio.setAmbientWindSpeed(this.windSpeedMs);
    if (notify) {
      golfAudio.playUiClick(640);
      if (this.isInSetupPhase()) {
        this.previewDirty = true;
        this.lastPreviewSimMs = performance.now();
      }
      this.pushHudSnapshot(true);
    }
  }

  public startPlayHole1(): void {
    void this.selectHole(this.currentHole.number, true);
  }

  /**
   * Switches smoothly to any loaded hole with a snappy per-hole preloader overlay,
   * warming hazard stakes, Drop Zone, minimap, green break grid, and 1 silent GPU frame
   * before reveal so switching holes is lightning fast with ZERO pop-in!
   */
  public async selectHole(holeNumber: number, startPlaying = true): Promise<void> {
    if (this.disposed || this.phase === 'loading') return;
    const rt = this.holeRuntimes.get(holeNumber);
    if (!rt) return;

    const switchToken = ++this.holeSwitchToken;
    golfAudio.unlockAndPreload();
    golfAudio.playUiClick(700);

    const setPreload = (progress: number, message: string) => {
      if (this.disposed || switchToken !== this.holeSwitchToken) return;
      this.holeLoading = {
        holeNumber: rt.hole.number,
        holeName: rt.hole.name,
        par: rt.hole.par,
        distanceM: rt.distanceM,
        progress,
        message,
      };
      this.pushHudSnapshot(true);
    };

    const alreadyPrewarmed = Boolean(rt.hazardStakesAndDropZone && rt.minimapData);
    setPreload(alreadyPrewarmed ? 45 : 18, `Loading Hole ${rt.hole.number}: ${rt.hole.name}...`);
    // Yield 1 animation frame so the crisp Hole Preloader paints immediately on screen!
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    if (this.disposed || switchToken !== this.holeSwitchToken) return;

    this.currentHole = rt.hole;
    this.teePos = rt.teePos.clone();
    this.pinPos = rt.pinPos.clone();
    this.flagBasePos = rt.pinPos.clone();
    this.greenPinBounds = rt.greenPinBounds;
    this.holeDistanceM = rt.distanceM;
    this.flagNode = rt.flagNode;
    this.animatedFlagstick = rt.animatedFlagstick;
    this.flagPullHoldSec = 0;

    // Reset cached camera floor/spring-arm probes so switching holes snaps cleanly to the new tee box Shot Cam!
    this.lastIdealSafetyResultY = Number.NaN;
    this.lastSpringOutY = Number.NaN;
    this.lastNoClipCamPos.set(Number.NaN, Number.NaN, Number.NaN);
    this.obsFadeSettled = false;

    if (!rt.hazardStakesAndDropZone) {
      setPreload(42, 'Placing hazard stakes & Drop Zone...');
      await this.yieldToBrowser();
      if (this.disposed || switchToken !== this.holeSwitchToken) return;
      this.ensureHoleHazardRig(rt);
    }
    this.hazardStakesAndDropZone = rt.hazardStakesAndDropZone;

    if (!rt.minimapData) {
      setPreload(70, 'Calibrating top-down hole minimap...');
      await this.yieldToBrowser();
      if (this.disposed || switchToken !== this.holeSwitchToken) return;
      rt.minimapData = this.buildMinimapDataForHole(rt.teePos, rt.pinPos);
    }
    this.minimapData = rt.minimapData;

    setPreload(88, 'Setting up Tee Box Shot Cam & Green Grid...');
    await this.yieldToBrowser();
    if (this.disposed || switchToken !== this.holeSwitchToken) return;

    this.greenGrid.rebuild(this.teePos, this.pinPos, this.sampleTerrain, true);

    if (startPlaying) {
      this.resetHole(false);
    } else {
      const mid = Vector3.Lerp(this.teePos, this.pinPos, 0.52);
      const holeDist = Math.max(40, Math.hypot(this.pinPos.x - this.teePos.x, this.pinPos.z - this.teePos.z));
      const baseOffset = this.teePos.subtract(mid);
      const camElev = Math.max(this.teePos.y + 10.5, mid.y + Math.min(34, 19.5 + Math.max(0, holeDist - 150) * 0.08));
      this.camPosCurrent.set(mid.x + baseOffset.x * 0.88, camElev, mid.z + baseOffset.z * 0.88);
      this.camTargetCurrent.copyFrom(Vector3.Lerp(mid, this.pinPos, 0.35).add(new Vector3(0, 1.2, 0)));
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      this.enterMenu();
    }

    // Warm 1 silent GPU frame behind the preloader so shadows/frustum chunks are 100% ready at reveal!
    if (!this.contextLost && !this.renderHalted && this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0) {
      this.scene.render();
    }
    setPreload(100, 'Ready!');
    await new Promise<void>((resolve) => window.setTimeout(resolve, alreadyPrewarmed ? 90 : 120));
    if (this.disposed || switchToken !== this.holeSwitchToken) return;

    this.holeLoading = null;
    this.pushHudSnapshot(true);
  }

  public playNextHole(): void {
    const readyNums = Array.from(this.holeRuntimes.keys()).sort((a, b) => a - b);
    if (readyNums.length === 0) return;
    const idx = readyNums.indexOf(this.currentHole.number);
    const nextNum = readyNums[(idx + 1) % readyNums.length];
    void this.selectHole(nextNum, true);
  }

  public toggleFlyover(): void {
    golfAudio.unlockAndPreload();
    golfAudio.playUiClick(610);
    if (this.phase === 'flyover') {
      // Pressing Flythrough again cancels and cuts straight back to shot view!
      this.skipFlyover();
      return;
    }
    if (this.isInSetupPhase()) {
      this.phase = 'flyover';
      this.flyoverTime = 0;
      this.directionArrowRoot.setEnabled(false);
      this.heightArrowRoot.setEnabled(false);
      // Start smoothly right above/behind the Tee Box looking down the hole toward the island green!
      const toPin = new Vector3(this.pinPos.x - this.teePos.x, 0, this.pinPos.z - this.teePos.z);
      const fwd = toPin.lengthSquared() > 1 ? toPin.normalize() : this.aimDirXZ;
      const right = Vector3.Cross(Vector3.Up(), fwd).normalize();
      const startCamPos = this.teePos
        .subtract(fwd.scale(8.5))
        .add(right.scale(2.4))
        .add(new Vector3(0, 6.4, 0));
      const startTarget = Vector3.Lerp(this.teePos, this.pinPos, 0.55).add(new Vector3(0, 1.0, 0));
      this.camPosCurrent.copyFrom(startCamPos);
      this.clampCameraAboveFloor(this.camPosCurrent, true);
      this.camTargetCurrent.copyFrom(startTarget);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      // Restore full visibility on any sightline-faded props during aerial flythrough
      for (let i = 0; i < this.occludableProps.length; i++) {
        const m = this.occludableProps[i].mesh;
        if (!m.isVisible || m.visibility < 1) {
          m.isVisible = true;
          m.visibility = 1;
        }
      }
      golfAudio.playCameraZoom('sweep');
      this.pushHudSnapshot(true);
    }
  }

  public resetHole(withFlyover = false): void {
    this.randomizeWind();
    this.strokeNumber = 1;
    this.settleTimer = 0;
    this.impactTriggered = false;
    this.isDragging = false;
    this.activePointerId = null;
    this.pendingAimDeltaDeg = 0;
    this.pendingHeightDeltaDeg = 0;
    this.previewDirty = false;
    this.ballState = createIdleBallState(this.teePos, 'tee');
    this.lastSafePos = this.teePos.clone();
    this.lastSafeLie = 'tee';
    this.clearShotTracer();
    this.turfImpactFx.clearDivots();
    this.banner = null;
    this.bannerTimer = 0;
    this.lastShotQuality = null;
    this.greenGrid.setVisible(false, true);
    this.greenGrid.setBeadsVisible(false, true);
    this.greenGridAutoShownThisShot = false;
    this.prepareForNextShot(withFlyover);
  }

  public mulligan(): void {
    if (this.phase === 'loading' || this.phase === 'menu') return;
    golfAudio.playUiClick(480);
    this.settleTimer = 0;
    this.impactTriggered = false;
    this.isDragging = false;
    this.activePointerId = null;
    this.pendingAimDeltaDeg = 0;
    this.pendingHeightDeltaDeg = 0;
    this.previewDirty = false;
    // Restore ball cleanly to the previous shot's safe starting lie & snap camera straight back!
    this.ballState = createIdleBallState(this.lastSafePos, this.lastSafeLie);
    this.clearShotTracer();
    this.turfImpactFx.clearDivots();
    this.banner = null;
    this.bannerTimer = 0;
    this.lastShotQuality = null;
    this.greenGridAutoShownThisShot = false;
    this.prepareForNextShot(false);
  }

  private prepareForNextShot(startFlyover: boolean): void {
    // Always restore ball visibility (in case previous shot sank into water hazard!) & clear previous tracer!
    this.golfBallMesh.isVisible = true;
    this.clearShotTracer();
    this.greenOccasionZoomActive = false;
    this.greenOccasionZoomBlend = 0;
    this.mapInspectTarget = null;
    this.mapInspectTimer = 0;
    this.mapInspectTip = null;
    this.camera.fov = this.baseAdaptiveFovRad;
    this.meterPower01 = 0;
    this.meterLockedPower01 = null;
    this.meterPointerU = ARC_SWEET_U;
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
    this.shotCurveMode = 'straight';
    this.shotCurveSelecting = false;
    this.shotCurveSweep01 = 0;
    this.shotCurveSweepDir = 1;
    this.shotCurveLockedAmount = 0;
    this.launchHeightDeltaDeg = 0;
    this.userBackspin01 = 0;
    this.backspinEligible = distM >= 100 && PGA_TOUR_CLUBS[this.clubIndex].category !== 'putter';
    this.backspinWindowActive = false;

    // Cache exact ground Y & surface normal under the ball ONCE so mouse-drag aiming does ZERO raycasts!
    const gBall = this.sampleTerrain(this.ballState.pos.x, this.ballState.pos.z, this.ballState.pos.y + 6);
    this.currentBallGroundY = gBall.hit ? gBall.y : this.ballState.pos.y - BALL_RADIUS_M;
    this.currentBallNormal =
      gBall.hit && gBall.normal.lengthSquared() > 0.1 ? gBall.normal.normalize() : Vector3.Up();

    // Update golf ball, wooden golf tee (on tee box), ball grounded contact shadow & golfer stance
    this.golfBallMesh.position.copyFrom(this.ballState.pos);
    this.golfBallMesh.scaling.setAll(1);
    this.flyingGolfTee.placeOnTee(this.ballState.pos, this.currentBallGroundY, this.ballState.surface === 'tee');
    // Trigger fresh elastic wobble-in animation for compass & aim arrow on every new shot!
    this.compassAnimT = 0;
    this.compassWobbleAge = 0;
    this.compassWasOpen = false;
    this.compassGridDirty = true;
    this.mainArrowAnimT = 0;
    this.mainArrowWobbleAge = 0;
    this.mainArrowWasOpen = false;
    this.drawArrowAnimT = 0;
    this.drawArrowWasOpen = false;
    this.fadeArrowAnimT = 0;
    this.fadeArrowWasOpen = false;
    this.contactShadows.updateBallContactShadow(
      this.ballState.pos,
      this.currentBallGroundY,
      this.currentBallNormal,
      true,
    );
    this.alignGolferToBallAndAim(true);
    this.scrubGolferToSeconds(MIXAMO_T_ADDRESS);

    // Automatically activate putting camera + 3D Green Grid & Break Dots STRICTLY when player is on the green!
    const onGreen = this.ballState.surface === 'green';
    const isPutting = onGreen || PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
    this.cameraMode = isPutting ? 'putting' : 'address';
    if (onGreen) {
      this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
      this.greenGrid.setVisible(true);
      this.greenGrid.setBeadsVisible(this.ballGridVisible);
    } else {
      this.greenGrid.setVisible(false);
      this.greenGrid.setBeadsVisible(false);
    }

    if (startFlyover) {
      this.phase = 'flyover';
      this.flyoverTime = 0;
      const startCamPos = this.pinPos.add(this.aimDirXZ.scale(18)).add(new Vector3(12, 16, 0));
      this.camPosCurrent.copyFrom(startCamPos);
      this.camTargetCurrent.copyFrom(this.pinPos);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      golfAudio.playCameraZoom('sweep');
    } else {
      // Go straight to Direct Swing Mode (club, aim, height & 3-click swing all ready immediately!)
      const wasActivePhase = this.phase !== 'loading';
      this.phase = 'aiming';
      this.waterSplashPos = null;
      const ideal = this.computeIdealCamera();
      this.applyIdealCameraSafety(ideal.pos, this.ballState.pos, false);
      this.camPosCurrent.copyFrom(ideal.pos);
      this.clampCameraAboveFloor(this.camPosCurrent, false);
      if (wasActivePhase) {
        golfAudio.playCameraZoom('in');
      }
      this.camTargetCurrent.copyFrom(ideal.target);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
    }

    this.updateShotPreview();
    this.updateSetupArrows();
    this.pushHudSnapshot(true);
  }

  /**
   * Aligns the golfer to the current aim direction AND exact terrain slope so BOTH shoes stay
   * planted flush on hills, sidehills, mounds, and downhill lies with ZERO floating or clipping!
   */
  private alignGolferToBallAndAim(exactRaycastFeet = false): void {
    if (!this.golferPivot) return;

    // 1. Signed yaw angle in Babylon LH XZ plane from default Blender tee-to-pin direction to aimDirXZ
    const a = this.golferNaturalHitDirXZ;
    const b = this.aimDirXZ;
    const crossY = a.z * b.x - a.x * b.z;
    const dot = a.x * b.x + a.z * b.z;
    const yaw = Math.atan2(crossY, dot);

    // 2. Compute exact rotated world XZ of the golfer's stance center & left/right shoes around the ball
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const ox = this.golferStanceOffsetLocal.x;
    const oz = this.golferStanceOffsetLocal.z;
    const rotOffX = ox * cosY + oz * sinY;
    const rotOffZ = -ox * sinY + oz * cosY;
    const footWorldX = this.ballState.pos.x + rotOffX;
    const footWorldZ = this.ballState.pos.z + rotOffZ;

    // 3. Evaluate exact terrain height & slope normal across the golfer's left foot, right foot, and ball!
    const n = this.currentBallNormal;
    const ny = Math.max(0.35, n.y);
    let footGroundY = this.currentBallGroundY - (n.x * rotOffX + n.z * rotOffZ) / ny;
    let slopeN = n.clone();

    if (exactRaycastFeet) {
      const stanceHalfW = 0.24;
      const gMid = this.sampleTerrain(footWorldX, footWorldZ, this.ballState.pos.y + 4.5);
      const gLead = this.sampleTerrain(
        footWorldX + b.x * stanceHalfW,
        footWorldZ + b.z * stanceHalfW,
        this.ballState.pos.y + 4.5,
      );
      const gTrail = this.sampleTerrain(
        footWorldX - b.x * stanceHalfW,
        footWorldZ - b.z * stanceHalfW,
        this.ballState.pos.y + 4.5,
      );

      // Filter out sudden boulder/rock spikes above terrain so standing near a rock never levitates the golfer!
      const validGroundY = (s: TerrainSample): number | null => {
        if (!s.hit) return null;
        if (s.surface === 'rock' && s.y > this.currentBallGroundY + 0.35) return null;
        return s.y;
      };

      const yMid = validGroundY(gMid);
      const yLead = validGroundY(gLead);
      const yTrail = validGroundY(gTrail);
      const validYs = [yMid, yLead, yTrail].filter((v): v is number => v !== null);

      if (validYs.length > 0) {
        const avgY = validYs.reduce((acc, v) => acc + v, 0) / validYs.length;
        const minY = Math.min(...validYs);
        // Clamp extreme rock/cliff jumps relative to ball ground so club stays naturally connected to ball
        const rawPlantedY = avgY * 0.65 + minY * 0.35;
        footGroundY = Math.max(this.currentBallGroundY - 0.55, Math.min(this.currentBallGroundY + 0.45, rawPlantedY));
      }

      // Compute true local terrain slope normal directly from the 3-point triangle (Ball, Lead Foot, Trail Foot)!
      if (yLead !== null && yTrail !== null) {
        const pBall = new Vector3(this.ballState.pos.x, this.currentBallGroundY, this.ballState.pos.z);
        const pLead = new Vector3(footWorldX + b.x * stanceHalfW, yLead, footWorldZ + b.z * stanceHalfW);
        const pTrail = new Vector3(footWorldX - b.x * stanceHalfW, yTrail, footWorldZ - b.z * stanceHalfW);
        const v1 = pLead.subtract(pBall);
        const v2 = pTrail.subtract(pBall);
        const triN = Vector3.Cross(v1, v2);
        if (triN.lengthSquared() > 1e-4) {
          triN.normalize();
          if (triN.y < 0) triN.scaleInPlace(-1);
          // Blend sampled triangle normal (70%) with surface normal (30%) for silky natural slope alignment!
          const gNorm = gMid.hit && gMid.surface !== 'rock' ? gMid.normal : n;
          slopeN = triN.scale(0.7).add(gNorm.scale(0.3)).normalize();
        }
      } else if (gMid.hit && gMid.surface !== 'rock' && gMid.normal.lengthSquared() > 0.1) {
        slopeN = gMid.normal.normalize();
      }
    }

    // 4. Conform golfer stance cleanly to terrain slope (80% blend capped at ±22° for natural athletic balance)
    const localNx = slopeN.x * cosY - slopeN.z * sinY;
    const localNz = slopeN.x * sinY + slopeN.z * cosY;
    const maxTiltRad = (22 * Math.PI) / 180;
    const tiltX = Math.max(-maxTiltRad, Math.min(maxTiltRad, Math.atan2(localNz, Math.max(0.35, slopeN.y)) * 0.8));
    const tiltZ = Math.max(-maxTiltRad, Math.min(maxTiltRad, -Math.atan2(localNx, Math.max(0.35, slopeN.y)) * 0.8));

    // 5. EXACT PIVOT-COMPENSATED FOOT GROUNDING:
    // Because golferPivot rotates around the ball while his shoes sit at local (ox, 0, oz),
    // subtract the exact rotated Y offset of his shoes so his soles ALWAYS sit flush on `footGroundY`!
    const rotMat = Matrix.RotationYawPitchRoll(yaw, tiltX, tiltZ);
    const rotatedFoot = Vector3.TransformCoordinates(new Vector3(ox, 0, oz), rotMat);
    const pivotY = footGroundY - rotatedFoot.y + 0.006;

    this.golferPivot.position.set(this.ballState.pos.x, pivotY, this.ballState.pos.z);
    this.golferPivot.rotation.set(tiltX, yaw, tiltZ);

    // Sync crisp grounded shoe & stance contact AO shadows right under the golfer's soles!
    this.golferFootWorldPos.set(footWorldX, footGroundY, footWorldZ);
    const aimYaw = Math.atan2(this.aimDirXZ.x, this.aimDirXZ.z);
    this.contactShadows.updateGolferContactShadow(footWorldX, footGroundY, footWorldZ, aimYaw, slopeN, true);
  }

  /**
   * Directly evaluates every bone channel in the Mixamo AnimationGroup at exact seconds `sec`.
   * Immune to paused/speedRatio=0 quirks — guarantees 100 FPS frame-accurate backswing & impact!
   */
  private scrubGolferToSeconds(sec: number): void {
    if (!this.mixamoAnim) return;
    const minSec = 0.041666;
    const clampedSec = Math.max(minSec, Math.min(MIXAMO_TOTAL_SEC, sec));
    this.currentGolferSec = clampedSec;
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
    if (this.windSpeedMs !== this.cachedWindSpeedMs || this.windDirDeg !== this.cachedWindDirDeg) {
      this.cachedWindSpeedMs = this.windSpeedMs;
      this.cachedWindDirDeg = this.windDirDeg;
      const rad = (this.windDirDeg * Math.PI) / 180;
      this.scratchWindVecXZ.set(Math.sin(rad) * this.windSpeedMs, 0, Math.cos(rad) * this.windSpeedMs);
    }
    return this.scratchWindVecXZ;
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
        shotCurveAmount: this.shotCurveMode === 'straight' ? 0 : this.shotCurveLockedAmount,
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

  /**
   * Computes exact 3D slope-conforming roll, base lift, and minimum pitch across the ENTIRE arrow footprint
   * (centerline + both left/right wings!) so the putting arrow, loft arrow, and Draw/Fade arrows NEVER
   * penetrate ANY uphill, downhill, sidehill, or mound surface (cached for constant 100 FPS!).
   */
  private computeArrowSlopeFit(aimYaw: number, isPutt: boolean): { minPitchDeg: number; rollRad: number; liftY: number } {
    const baseY = this.currentBallGroundY;
    const n = this.currentBallNormal;
    const ny = Math.max(0.25, n.y);
    const fwdX = this.aimDirXZ.x;
    const fwdZ = this.aimDirXZ.z;
    // Left-handed Babylon: Up × Forward = Right = (fwdZ, 0, -fwdX)
    const rightX = fwdZ;
    const rightZ = -fwdX;

    const key = `${isPutt ? 'P' : 'S'}_${Math.round(this.ballState.pos.x * 5)},${Math.round(this.ballState.pos.z * 5)},${Math.round(aimYaw * 42)}`;
    if (key !== this.cachedArrowSlopeKey) {
      this.cachedArrowSlopeKey = key;

      const basePivotY = baseY + (isPutt ? 0.065 : 0.09);
      const minClearM = isPutt ? 0.065 : 0.15;
      const dists = isPutt ? [0.5, 1.25, 2.2] : [0.65, 1.5, 2.55];
      const latSpan = isPutt ? 0.48 : 1.05;
      const lats = [-latSpan, 0, latSpan];

      // 1. Sample 3x3 terrain heights across the full width & length of the arrow(s)
      const samples: Array<{ dist: number; lat: number; y: number }> = [];
      let crossSlopeSum = 0;
      let crossSlopeCount = 0;
      for (let di = 0; di < dists.length; di++) {
        const dist = dists[di];
        let leftY: number | null = null;
        let rightY: number | null = null;
        for (let li = 0; li < lats.length; li++) {
          const lat = lats[li];
          const px = this.ballState.pos.x + fwdX * dist + rightX * lat;
          const pz = this.ballState.pos.z + fwdZ * dist + rightZ * lat;
          const s = this.sampleTerrain(px, pz, basePivotY + 8);
          if (s.hit) {
            samples.push({ dist, lat, y: s.y });
            if (lat < 0) leftY = s.y;
            else if (lat > 0) rightY = s.y;
          }
        }
        if (leftY !== null && rightY !== null) {
          crossSlopeSum += (rightY - leftY) / (latSpan * 2);
          crossSlopeCount++;
        }
      }

      // 2. Smooth cross-slope roll matching the true sidehill plane so left/right wings stay parallel to ground!
      const localRightTan = -(n.x * rightX + n.z * rightZ) / ny;
      const avgRightTan = crossSlopeCount > 0 ? crossSlopeSum / crossSlopeCount : localRightTan;
      const blendedRightTan = localRightTan * 0.35 + avgRightTan * 0.65;
      const rollRad = Math.max((-28 * Math.PI) / 180, Math.min((28 * Math.PI) / 180, Math.atan(blendedRightTan)));
      const sinRoll = Math.sin(rollRad);

      // 3. Base lift guard if a sharp bump/ridge right next to the ball rises under the arrow base
      let extraLift = 0;
      for (let i = 0; i < samples.length; i++) {
        const sp = samples[i];
        if (sp.dist <= 0.75) {
          const reqBaseY = sp.y + minClearM - sp.lat * sinRoll;
          if (reqBaseY > basePivotY + extraLift) {
            extraLift = Math.min(0.26, reqBaseY - basePivotY);
          }
        }
      }

      // 4. Exact worst-case minimum pitch across ALL 9 footprint points so ZERO corners ever clip!
      const effectivePivotY = basePivotY + extraLift;
      const localFwdTan = -(n.x * fwdX + n.z * fwdZ) / ny;
      let minPitchDeg = (Math.atan(localFwdTan) * 180) / Math.PI + (isPutt ? 0.5 : 4.5);

      for (let i = 0; i < samples.length; i++) {
        const sp = samples[i];
        const neededTipY = sp.y + minClearM - sp.lat * sinRoll;
        const reqDeg = (Math.atan2(neededTipY - effectivePivotY, sp.dist) * 180) / Math.PI;
        if (reqDeg > minPitchDeg) minPitchDeg = reqDeg;
      }

      this.cachedArrowRollRad = rollRad;
      this.cachedArrowLiftY = extraLift;
      this.cachedArrowMinDeg = isPutt
        ? Math.max(-14, Math.min(32, minPitchDeg))
        : Math.max(5.0, Math.min(72, minPitchDeg));
    }

    return {
      minPitchDeg: this.cachedArrowMinDeg,
      rollRad: this.cachedArrowRollRad,
      liftY: this.cachedArrowLiftY,
    };
  }

  private computeMinArrowClearanceDeg(aimYaw: number, isPutt: boolean): number {
    return this.computeArrowSlopeFit(aimYaw, isPutt).minPitchDeg;
  }

  /**
   * Caches a 7x7 local world-space terrain height patch (2.9m x 2.9m) centered directly under the golfer's feet.
   * Re-sampled ONLY when the player's stance shifts > 0.15m or on a new shot -> 0 raycasts while aiming or swinging!
   */
  private ensureCompassTerrainGrid(cx: number, cy: number, cz: number): void {
    const movedSq =
      (cx - this.compassGridCenterX) * (cx - this.compassGridCenterX) +
      (cz - this.compassGridCenterZ) * (cz - this.compassGridCenterZ);
    if (!this.compassGridDirty && Number.isFinite(movedSq) && movedSq < 0.0225 && Math.abs(cy - this.compassGridBaseY) < 0.08) {
      return;
    }
    const N = 7;
    const half = 1.45;
    const step = (half * 2) / (N - 1);
    for (let iz = 0; iz < N; iz++) {
      const wz = cz - half + iz * step;
      for (let ix = 0; ix < N; ix++) {
        const wx = cx - half + ix * step;
        const s = this.sampleTerrain(wx, wz, cy + 4.5);
        let y = cy;
        if (s.hit && Number.isFinite(s.y)) {
          // Follow all ground/green/bunker/rock surfaces while clamping extreme stray overhangs
          y = Math.max(cy - 2.4, Math.min(cy + 2.4, s.y));
        }
        this.compassHeightGrid[iz * N + ix] = y;
      }
    }
    this.compassGridCenterX = cx;
    this.compassGridCenterZ = cz;
    this.compassGridBaseY = cy;
    this.compassGridDirty = false;
    this.compassLastYaw = Number.NaN;
    this.compassLastScale = Number.NaN;
  }

  /**
   * Bilinearly samples exact terrain height + a convex-ridge clearance boost from the cached 7x7 grid
   * so triangles spanning curved green crests, mounds, or bunker lips NEVER penetrate any surface!
   */
  private sampleCompassGridSafeY(wx: number, wz: number, fallbackY: number): number {
    const N = 7;
    const half = 1.45;
    const span = half * 2;
    const u = Math.max(0, Math.min(1, (wx - (this.compassGridCenterX - half)) / span)) * (N - 1);
    const v = Math.max(0, Math.min(1, (wz - (this.compassGridCenterZ - half)) / span)) * (N - 1);
    const ix0 = Math.min(N - 2, Math.floor(u));
    const iz0 = Math.min(N - 2, Math.floor(v));
    const fx = u - ix0;
    const fz = v - iz0;
    const g = this.compassHeightGrid;
    const h00 = g[iz0 * N + ix0];
    const h10 = g[iz0 * N + ix0 + 1];
    const h01 = g[(iz0 + 1) * N + ix0];
    const h11 = g[(iz0 + 1) * N + ix0 + 1];
    if (!Number.isFinite(h00)) return fallbackY + 0.018;
    const h0 = h00 + (h10 - h00) * fx;
    const h1 = h01 + (h11 - h01) * fx;
    const interpY = h0 + (h1 - h0) * fz;
    const maxCorner = Math.max(h00, h10, h01, h11);
    // Subtle convex crest cushion prevents triangle edges from ever dipping beneath curved hills/green lips!
    const slopeSpread = maxCorner - Math.min(h00, h10, h01, h11);
    const clearance = 0.018 + Math.min(0.055, slopeSpread * 0.16);
    return interpY + clearance;
  }

  /**
   * Conforms every vertex of the Golden Compass mesh directly to the terrain under the player's feet
   * at the exact live aim yaw & pulse scale — 0 raycasts, 0 allocations, 0 surface penetration!
   */
  private conformCompassToTerrain(yaw: number, scale: number, force = false): void {
    if (!this.ballCompassRing || !this.compassBaseLocalXZ || !this.compassLivePositions) return;
    const cx = this.golferFootWorldPos.x;
    const cy = this.golferFootWorldPos.y;
    const cz = this.golferFootWorldPos.z;
    this.ensureCompassTerrainGrid(cx, cy, cz);

    if (
      !force &&
      Math.abs(yaw - this.compassLastYaw) < 0.0005 &&
      Math.abs(scale - this.compassLastScale) < 0.001
    ) {
      return;
    }
    this.compassLastYaw = yaw;
    this.compassLastScale = scale;

    this.directionArrowRoot.position.set(cx, cy, cz);
    this.directionArrowRoot.rotationQuaternion = null;
    this.directionArrowRoot.rotation.set(0, 0, 0);
    this.ballCompassRing.position.set(0, 0, 0);
    this.ballCompassRing.rotation.set(0, 0, 0);
    this.ballCompassRing.scaling.set(1, 1, 1);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const baseXZ = this.compassBaseLocalXZ;
    const outPos = this.compassLivePositions;
    const vCount = baseXZ.length / 2;

    for (let i = 0; i < vCount; i++) {
      const bx = baseXZ[i * 2];
      const bz = baseXZ[i * 2 + 1];
      const rx = (bx * cosY + bz * sinY) * scale;
      const rz = (-bx * sinY + bz * cosY) * scale;
      const safeY = this.sampleCompassGridSafeY(cx + rx, cz + rz, cy);
      outPos[i * 3] = rx;
      outPos[i * 3 + 1] = safeY - cy;
      outPos[i * 3 + 2] = rz;
    }
    this.ballCompassRing.updateVerticesData(VertexBuffer.PositionKind, outPos, false, false);
  }

  private updateSetupArrows(): void {
    const aimYaw = Math.atan2(this.aimDirXZ.x, this.aimDirXZ.z);
    const baseY = this.currentBallGroundY;

    // 1. Terrain-Conforming Glowing Tactical Compass Ring centered RIGHT under the player's feet (ZERO surface penetration!)
    const showCompass = this.isInSetupPhase() || this.phase === 'backswing' || this.phase === 'accuracy';
    if (showCompass || this.compassAnimT > 0.01) {
      this.conformCompassToTerrain(aimYaw, Math.max(0.05, this.compassAnimT || 1.0), true);
      if (this.ballCompassRing) {
        this.ballCompassRing.isVisible = this.ballGridVisible;
      }
      for (const tick of this.directionChevrons) {
        tick.isVisible = this.ballGridVisible;
      }
      this.directionArrowMat.alpha = 0.96;
      this.directionArrowMat.albedoColor.copyFrom(DIR_ARROW_ALBEDO_COL);
      this.directionArrowMat.emissiveColor.copyFrom(DIR_ARROW_EMISSIVE_COL);
    }

    // 2. Reference-Matched Luminous Translucent Golden Aim & Loft Arrow (3D slope-conforming + elastic wobble-settle!)
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const isPutt = club.category === 'putter';
    const showHeightArrow = this.isInSetupPhase();
    if (showHeightArrow || this.mainArrowAnimT > 0.01) {
      const fit = this.computeArrowSlopeFit(aimYaw, isPutt);
      this.heightArrowRoot.position.set(this.ballState.pos.x, baseY + (isPutt ? 0.04 : 0.03), this.ballState.pos.z);
      this.heightArrowRoot.rotation.y = aimYaw;
      if (isPutt) {
        // Putting arrow conforms seamlessly to BOTH forward & sidehill green slope — ZERO artificial loft & ZERO surface penetration!
        this.heightArrowPivot.position.set(0, 0.025 + fit.liftY, 0.12);
        this.mainArrowBasePitchRad = -(fit.minPitchDeg * Math.PI) / 180;
        this.mainArrowBaseRollRad = fit.rollRad;
        this.mainArrowBaseScaleX = 0.72;
        this.mainArrowBaseScaleZ = 0.88;
      } else {
        this.heightArrowPivot.position.set(0, 0.06 + fit.liftY, 0.12);
        const actualLaunchDeg = computeActualLaunchDeg(club, this.launchHeightDeltaDeg, this.shotShape);
        const safeLaunchDeg = Math.max(actualLaunchDeg, fit.minPitchDeg);
        // Apply gentle sidehill roll clearance so neither the main arrow nor flanking Draw/Fade arrows ever clip sidehills!
        this.mainArrowBasePitchRad = -(safeLaunchDeg * Math.PI) / 180;
        this.mainArrowBaseRollRad = fit.rollRad * 0.85;
        this.mainArrowBaseScaleX = 1.0;
        this.mainArrowBaseScaleZ = 1.0;
      }
      if (this.glowArrowShaderMat) {
        if (isPutt) {
          this.glowArrowShaderMat.setColor3('uBaseColor', PUTT_ARROW_BASE_COL);
          this.glowArrowShaderMat.setColor3('uRimColor', PUTT_ARROW_RIM_COL);
        } else if (this.launchHeightDeltaDeg >= 1.5) {
          this.glowArrowShaderMat.setColor3('uBaseColor', HIGH_ARROW_BASE_COL);
          this.glowArrowShaderMat.setColor3('uRimColor', HIGH_ARROW_RIM_COL);
        } else if (this.launchHeightDeltaDeg <= -1.5) {
          this.glowArrowShaderMat.setColor3('uBaseColor', LOW_ARROW_BASE_COL);
          this.glowArrowShaderMat.setColor3('uRimColor', LOW_ARROW_RIM_COL);
        } else {
          this.glowArrowShaderMat.setColor3('uBaseColor', STD_ARROW_BASE_COL);
          this.glowArrowShaderMat.setColor3('uRimColor', STD_ARROW_RIM_COL);
        }
      }
      this.updateCurvedArrowVisuals();
    }
  }

  /**
   * Drives silky elastic quick-wobble-then-settle animate-in & snappy animate-out for:
   *  - Modern Tactical Compass (with live Swing-Synced Pulse during backswing & accuracy!)
   *  - Main Aim/Height Arrow
   *  - Optional Draw (left) & Fade (right) Curved Arrows (animate out on first click of Draw/Fade button!)
   */
  private tickShotIndicators(dt: number): void {
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const isPutt = club.category === 'putter';
    const inSetup = this.isInSetupPhase();
    const inSwing = this.phase === 'backswing' || this.phase === 'accuracy';

    const evalElastic = (t: number, wobbleAge: number, opening: boolean): { sc: number; wob: number } => {
      const clamped = Math.max(0, Math.min(1, t));
      if (!opening) {
        // Snappy smooth close-out curve
        const ease = clamped * clamped;
        return { sc: ease, wob: 0 };
      }
      // Crisp elastic pop-in + damped quick wobble then settle!
      const base = 1 - Math.pow(1 - clamped, 3);
      const wob = Math.sin(wobbleAge * 22.0) * Math.exp(-wobbleAge * 6.8) * 0.16;
      return { sc: Math.max(0.001, base + wob), wob };
    };

    // 1. Modern Compass: animate-in on setup, pulse IN SYNC with swing during backswing/accuracy, animate-out on downswing!
    const wantCompass = (inSetup || inSwing) && this.ballGridVisible;
    if (wantCompass && !this.compassWasOpen) {
      this.compassWobbleAge = 0;
    }
    this.compassWasOpen = wantCompass;
    this.compassWobbleAge += dt;
    this.compassAnimT = wantCompass
      ? Math.min(1, this.compassAnimT + dt * 4.8)
      : Math.max(0, this.compassAnimT - dt * 5.8);

    const compassActive = this.compassAnimT > 0.008;
    this.directionArrowRoot.setEnabled(compassActive);
    if (compassActive && this.ballCompassRing) {
      const { sc, wob } = evalElastic(this.compassAnimT, this.compassWobbleAge, wantCompass);
      let swingPulse = 1.0 + Math.sin(this.elapsedTotal * 3.8) * 0.04;
      let alphaBoost = 0.92;
      if (this.phase === 'backswing') {
        // Expands & intensifies live in exact sync with swing power gauge!
        const p = Math.max(0, Math.min(1.04, this.meterPower01));
        swingPulse = 0.94 + p * 0.24 + Math.sin(this.elapsedTotal * 11.0) * 0.025;
        alphaBoost = 0.88 + p * 0.12;
        this.compassHaloMat?.emissiveColor.set(1.0, 0.90 - p * 0.28, 0.42 - p * 0.22);
      } else if (this.phase === 'accuracy') {
        // Pulses tightly & flashes vibrant emerald-gold as pointer crosses sweet spot!
        const distSweet = Math.abs(this.meterAccuracyPos);
        const sweetGlow = Math.max(0, 1 - distSweet * 2.2);
        swingPulse = 0.98 + sweetGlow * 0.16 + Math.sin(this.elapsedTotal * 14.0) * 0.02;
        alphaBoost = 0.94 + sweetGlow * 0.06;
        this.compassHaloMat?.emissiveColor.set(1.0 - sweetGlow * 0.35, 0.96, 0.44 + sweetGlow * 0.28);
      } else {
        this.compassHaloMat?.emissiveColor.set(1.0, 0.90, 0.45);
      }
      const finalSc = sc * swingPulse;
      const aimYaw = Math.atan2(this.aimDirXZ.x, this.aimDirXZ.z);
      this.conformCompassToTerrain(aimYaw + wob * 0.45, finalSc, false);
      if (this.compassHaloMat) {
        this.compassHaloMat.alpha = Math.max(0, Math.min(1, this.compassAnimT * alphaBoost));
      }
    }

    // 2. Main Aim/Height Arrow: elastic quick wobble-then-settle in on setup, animate cleanly out on swing!
    const wantMainArrow = inSetup;
    if (wantMainArrow && !this.mainArrowWasOpen) {
      this.mainArrowWobbleAge = 0;
    }
    this.mainArrowWasOpen = wantMainArrow;
    this.mainArrowWobbleAge += dt;
    this.mainArrowAnimT = wantMainArrow
      ? Math.min(1, this.mainArrowAnimT + dt * 5.0)
      : Math.max(0, this.mainArrowAnimT - dt * 6.4);

    // 3. Draw & Fade Curved Arrows: hidden until user clicks Draw or Fade, then spring/wobble out cleanly!
    const wantDraw = inSetup && !isPutt && this.shotCurveMode === 'draw';
    if (wantDraw && !this.drawArrowWasOpen) {
      this.drawArrowWobbleAge = 0;
    }
    this.drawArrowWasOpen = wantDraw;
    this.drawArrowWobbleAge += dt;
    this.drawArrowAnimT = wantDraw
      ? Math.min(1, this.drawArrowAnimT + dt * 5.2)
      : Math.max(0, this.drawArrowAnimT - dt * 6.4);

    const wantFade = inSetup && !isPutt && this.shotCurveMode === 'fade';
    if (wantFade && !this.fadeArrowWasOpen) {
      this.fadeArrowWobbleAge = 0;
    }
    this.fadeArrowWasOpen = wantFade;
    this.fadeArrowWobbleAge += dt;
    this.fadeArrowAnimT = wantFade
      ? Math.min(1, this.fadeArrowAnimT + dt * 5.2)
      : Math.max(0, this.fadeArrowAnimT - dt * 6.4);

    const anyArrowActive = this.mainArrowAnimT > 0.008 || this.drawArrowAnimT > 0.008 || this.fadeArrowAnimT > 0.008;
    this.heightArrowRoot.setEnabled(anyArrowActive);

    if (anyArrowActive) {
      const mE = evalElastic(this.mainArrowAnimT, this.mainArrowWobbleAge, wantMainArrow);
      this.heightArrowPivot.rotation.set(
        this.mainArrowBasePitchRad + mE.wob * 0.42,
        0,
        this.mainArrowBaseRollRad + mE.wob * 0.32,
      );
      this.heightArrowPivot.scaling.set(this.mainArrowBaseScaleX, 1.0, this.mainArrowBaseScaleZ);

      if (this.mainArrowMesh) {
        const showM = this.mainArrowAnimT > 0.008;
        this.mainArrowMesh.setEnabled(showM);
        if (showM) {
          this.mainArrowMesh.scaling.set(mE.sc, 1.0, mE.sc);
          this.mainArrowMesh.position.z = 1.28 * Math.min(1.08, mE.sc);
        }
      }
      if (this.glowArrowShaderMat) {
        this.glowArrowShaderMat.setFloat('uAlphaScale', Math.min(1, this.mainArrowAnimT * 1.15));
      }

      if (this.drawArrowMesh) {
        const showD = this.drawArrowAnimT > 0.008;
        this.drawArrowMesh.setEnabled(showD);
        this.drawArrowMesh.isPickable = wantDraw;
        if (showD) {
          const dE = evalElastic(this.drawArrowAnimT, this.drawArrowWobbleAge, wantDraw);
          this.drawArrowMesh.scaling.set(dE.sc, 1.0, dE.sc);
          this.drawArrowMesh.position.set(-0.84 * (0.55 + 0.45 * dE.sc), 0.92, 1.68 * Math.min(1.08, dE.sc));
          this.drawArrowMesh.rotation.z = dE.wob * 0.45;
        }
      }

      if (this.fadeArrowMesh) {
        const showF = this.fadeArrowAnimT > 0.008;
        this.fadeArrowMesh.setEnabled(showF);
        this.fadeArrowMesh.isPickable = wantFade;
        if (showF) {
          const fE = evalElastic(this.fadeArrowAnimT, this.fadeArrowWobbleAge, wantFade);
          this.fadeArrowMesh.scaling.set(fE.sc, 1.0, fE.sc);
          this.fadeArrowMesh.position.set(0.84 * (0.55 + 0.45 * fE.sc), 0.92, 1.68 * Math.min(1.08, fE.sc));
          this.fadeArrowMesh.rotation.z = -fE.wob * 0.45;
        }
      }

      this.updateCurvedArrowVisuals();
    }
  }

  private updateCurvedArrowVisuals(): void {
    const t = this.elapsedTotal;
    const activeMag = this.shotCurveSelecting ? this.shotCurveSweep01 : Math.abs(this.shotCurveLockedAmount);

    if (this.drawArrowShaderMat) {
      this.drawArrowShaderMat.setFloat('uTime', t);
      this.drawArrowShaderMat.setColor3('uBaseColor', DRAW_BASE_COL);
      this.drawArrowShaderMat.setColor3('uRimColor', DRAW_RIM_COL);
      this.drawArrowShaderMat.setFloat('uBend', 0.24 + activeMag * 0.22);
      const pulse = this.shotCurveSelecting ? 0.88 + 0.12 * Math.sin(t * 8.0) : 0.96;
      this.drawArrowShaderMat.setFloat('uAlphaScale', Math.min(1, this.drawArrowAnimT * 1.2) * pulse);
    }

    if (this.fadeArrowShaderMat) {
      this.fadeArrowShaderMat.setFloat('uTime', t);
      this.fadeArrowShaderMat.setColor3('uBaseColor', FADE_BASE_COL);
      this.fadeArrowShaderMat.setColor3('uRimColor', FADE_RIM_COL);
      this.fadeArrowShaderMat.setFloat('uBend', 0.24 + activeMag * 0.22);
      const pulse = this.shotCurveSelecting ? 0.88 + 0.12 * Math.sin(t * 8.0) : 0.96;
      this.fadeArrowShaderMat.setFloat('uAlphaScale', Math.min(1, this.fadeArrowAnimT * 1.2) * pulse);
    }
  }

  public selectShotCurveMode(mode: ShotCurveMode): void {
    if (!this.isInSetupPhase()) return;
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    if (club.category === 'putter') return;

    // Clicking the already-active Draw or Fade button toggles cleanly back to Straight (0 curve)
    if (mode === 'straight' || this.shotCurveMode === mode) {
      this.shotCurveMode = 'straight';
      this.shotCurveSelecting = false;
      this.shotCurveSweep01 = 0;
      this.shotCurveSweepDir = 1;
      this.shotCurveLockedAmount = 0;
      golfAudio.playUiClick(460);
    } else {
      this.shotCurveMode = mode;
      this.shotCurveSelecting = true;
      this.shotCurveSweep01 = 0.08;
      this.shotCurveSweepDir = 1;
      this.shotCurveLockedAmount = 0;
      golfAudio.playUiClick(mode === 'draw' ? 620 : 660);
    }
    this.updateCurvedArrowVisuals();
    this.updateShotPreview();
    this.pushHudSnapshot(true);
  }

  public lockShotCurve(explicit01?: number): void {
    if (!this.isInSetupPhase() || this.shotCurveMode === 'straight') return;
    const mag = Math.max(0.08, Math.min(1, explicit01 !== undefined ? explicit01 : this.shotCurveSweep01));
    this.shotCurveSelecting = false;
    this.shotCurveSweep01 = mag;
    this.shotCurveLockedAmount = this.shotCurveMode === 'draw' ? -mag : mag;
    golfAudio.playUiClick(760);
    this.updateCurvedArrowVisuals();
    this.updateShotPreview();
    this.pushHudSnapshot(true);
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
      this.phase = 'aiming';
      const ideal = this.computeIdealCamera();
      this.applyIdealCameraSafety(ideal.pos, this.ballState.pos, false);
      this.camPosCurrent.copyFrom(ideal.pos);
      this.clampCameraAboveFloor(this.camPosCurrent, false);
      this.camTargetCurrent.copyFrom(ideal.target);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      golfAudio.playCameraZoom('in');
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

    if (this.phase === 'setup_club' || this.phase === 'setup_direction' || this.phase === 'setup_height') {
      this.phase = 'aiming';
    }

    if (this.phase === 'aiming') {
      // If the optional 1-Click Draw/Fade Curve Bar is sweeping, 1 click locks the curve strength first!
      if (this.shotCurveSelecting && this.shotCurveMode !== 'straight') {
        this.lockShotCurve();
        return;
      }
      // CLICK 1: Start backswing & seamless power gauge sweep rightward from SWEET_U!
      // Aim/Height & Draw/Fade arrows animate smoothly OUT while Modern Compass stays active pulsing in sync with the swing!
      if (this.cameraMode === 'map_overhead') {
        this.cancelMapInspect(false);
      }
      this.phase = 'backswing';
      this.meterPower01 = 0.02;
      this.meterPowerDir = 1;
      this.meterLockedPower01 = null;
      this.meterPointerU = powerToArcU(this.meterPower01);
      this.meterAccuracyPos = 0;
      this.meterLockedAccuracy = null;
      this.lastShotQuality = null;
      this.cameraMode = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter' ? 'putting' : 'address';
      golfAudio.playUiClick(520);
      this.pushHudSnapshot(true);
      return;
    }

    if (this.phase === 'backswing') {
      // CLICK 2: Lock power right where pointer is & reverse smoothly leftward — ZERO JUMP!
      const locked = Math.max(0.08, Math.min(1.04, this.meterPower01));
      this.meterLockedPower01 = locked;
      const startU = powerToArcU(locked);
      this.meterPointerU = startU;
      // Calibrate return travel time smoothly (~0.85s for full shot, ~0.62s for short chip/putt)
      const isPutt = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
      const distToSweet = Math.max(0.08, startU - ARC_SWEET_U);
      const returnDurSec = isPutt ? 0.72 + distToSweet * 0.45 : 0.46 + distToSweet * 0.56;
      this.meterAccuracyReturnSpeedU = distToSweet / returnDurSec;
      this.meterAccuracyPos = Math.min(1, (startU - ARC_SWEET_U) / 0.14);
      this.phase = 'accuracy';
      golfAudio.playUiClick(690);
      this.pushHudSnapshot(true);
      return;
    }

    if (this.phase === 'accuracy') {
      // CLICK 3: Lock accuracy right at the current continuous pointer position — ZERO JUMP!
      const deltaU = this.meterPointerU - ARC_SWEET_U;
      // Sweet spot forgiveness window: |deltaU| <= 0.018 is dead-pure 0.0, full ±1.0 at ±0.14u
      const rawAcc = Math.abs(deltaU) <= 0.014 ? 0 : deltaU / 0.14;
      this.commitDownswing(Math.max(-1, Math.min(1, rawAcc)));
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
      // Warm luminous golden-cream glowing energy tracer matching reference!
      this.tracerMat.emissiveColor = Color3.FromHexString('#ffe47a');
    } else if (absAcc <= 0.28) {
      this.lastShotQuality = clampedAcc < 0 ? 'NICE DRAW' : 'NICE FADE';
      this.tracerMat.emissiveColor = Color3.FromHexString('#d6ff78');
    } else if (absAcc <= 0.58) {
      this.lastShotQuality = clampedAcc < 0 ? 'PULL LEFT' : 'PUSH RIGHT';
      this.tracerMat.emissiveColor = Color3.FromHexString('#ffb647');
    } else {
      this.lastShotQuality = clampedAcc < 0 ? 'HOOK!' : 'SLICE!';
      this.tracerMat.emissiveColor = Color3.FromHexString('#ff6d4a');
    }

    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const isPutt = club.category === 'putter';
    this.swingTargetFinishSec =
      MIXAMO_T_IMPACT + (MIXAMO_T_FINISH_MAX - MIXAMO_T_IMPACT) * (isPutt ? 0.22 : 0.32 + 0.68 * Math.min(1, lockedPower));

    if (this.swingStyle === 'flow') {
      // FLOW HIT: All 3 clicks finished first! Now animate ONE unbroken athletic backswing -> peak -> downswing -> impact
      // calibrated directly to how far the user pushed the power meter!
      const backAmp = isPutt
        ? 0.08 + 0.26 * Math.min(1.04, lockedPower)
        : 0.14 + 0.86 * Math.min(1.02, lockedPower);
      this.flowBackswingPeakSec = MIXAMO_T_ADDRESS + (MIXAMO_T_BACKSWING_MAX - MIXAMO_T_ADDRESS) * backAmp;
      this.flowUseShortArc = isPutt || lockedPower < 0.78;
      this.flowBackswingDurSec = isPutt
        ? 0.26 + Math.min(1, lockedPower) * 0.20
        : 0.32 + Math.min(1, lockedPower) * 0.30;
      this.flowDownswingDurSec = isPutt
        ? 0.16 + Math.min(1, lockedPower) * 0.08
        : 0.18 + Math.min(1, lockedPower) * 0.09;
      this.flowSwingStage = 'backswing';
      this.flowStageElapsed = 0;
      this.swingAnimSec = MIXAMO_T_ADDRESS;
    } else {
      // CLASSIC (Default): Start downswing smoothly from the EXACT current held backswing timestamp (ZERO snap or jump!)
      this.flowSwingStage = 'none';
      this.swingAnimSec = this.currentGolferSec;
    }

    // Hide aiming guide once committed
    if (this.aimPreviewLines) this.aimPreviewLines.isVisible = false;
    this.landingRing.isVisible = false;
    this.pushHudSnapshot(true);
  }

  public setSwingStyle(style: SwingStyleMode): void {
    if (this.swingStyle === style) return;
    this.swingStyle = style;
    golfAudio.playUiClick(style === 'flow' ? 760 : 560);
    this.pushHudSnapshot(true);
  }

  public toggleSwingStyle(): void {
    this.setSwingStyle(this.swingStyle === 'classic' ? 'flow' : 'classic');
  }

  public randomizePinOnGreen(): void {
    if (this.phase === 'loading' || this.phase === 'flight' || this.phase === 'downswing' || this.phase === 'settling') {
      return;
    }
    const b = this.greenPinBounds;
    if (!b) return;

    const spanX = b.maxX - b.minX;
    const spanZ = b.maxZ - b.minZ;
    let bestPos: Vector3 | null = null;

    // Try up to 90 candidates keeping a clean USGA collar buffer (>= 1.25m inside the putting green!)
    for (let attempt = 0; attempt < 90; attempt++) {
      const collarMargin = attempt < 55 ? 1.25 : 0.7;
      const rx = b.minX + Math.random() * spanX;
      const rz = b.minZ + Math.random() * spanZ;

      // Require visible movement from current pin (>= 2.4m) and clear of the golf ball (>= 1.6m)
      if (Math.hypot(rx - this.pinPos.x, rz - this.pinPos.z) < 2.4) continue;
      if (Math.hypot(rx - this.ballState.pos.x, rz - this.ballState.pos.z) < 1.6) continue;

      const c = this.sampleTerrain(rx, rz, 30);
      if (!c.hit || c.surface !== 'green') continue;

      let allGreen = true;
      for (const [ox, oz] of [
        [collarMargin, 0],
        [-collarMargin, 0],
        [0, collarMargin],
        [0, -collarMargin],
      ] as const) {
        const s = this.sampleTerrain(rx + ox, rz + oz, c.y + 4);
        if (!s.hit || s.surface !== 'green') {
          allGreen = false;
          break;
        }
      }
      if (!allGreen) continue;

      bestPos = new Vector3(rx, c.y, rz);
      break;
    }

    if (!bestPos) return;

    this.pinPos.copyFrom(bestPos);
    this.flagBasePos.copyFrom(bestPos);
    if (this.animatedFlagstick) {
      this.animatedFlagstick.root.position.copyFrom(bestPos);
    } else if (this.flagNode) {
      this.flagNode.position.copyFrom(bestPos);
    }

    this.holeDistanceM = Math.round(
      Math.hypot(this.pinPos.x - this.teePos.x, this.pinPos.z - this.teePos.z),
    );

    if (this.minimapData) {
      this.minimapData = {
        ...this.minimapData,
        pinPos: { x: this.pinPos.x, z: this.pinPos.z },
      };
    }

    // Keep cached runtime data in sync for the active hole
    const activeRt = this.holeRuntimes.get(this.currentHole.number);
    if (activeRt) {
      activeRt.pinPos.copyFrom(bestPos);
      activeRt.distanceM = this.holeDistanceM;
      activeRt.minimapData = this.minimapData;
      this.holeDistancesByNumber[this.currentHole.number] = this.holeDistanceM;
    }

    // Re-aim golfer & setup arrows cleanly toward the fresh tournament pin location
    if (this.isInSetupPhase()) {
      const toPin = new Vector3(
        this.pinPos.x - this.ballState.pos.x,
        0,
        this.pinPos.z - this.ballState.pos.z,
      );
      const distM = toPin.length();
      if (distM > 0.1) {
        this.aimDirXZ = toPin.scale(1 / distM);
      }
      this.alignGolferToBallAndAim(true);
      if (this.isPlayerOnGreen() && this.greenGrid.isVisible()) {
        this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
      }
      this.updateShotPreview();
      this.updateSetupArrows();
    }

    golfAudio.playUiClick(740);
    this.pushHudSnapshot(true);
  }

  public adjustAimDeg(deltaDeg: number, fastDrag = true): void {
    if (this.phase !== 'setup_direction' && this.phase !== 'aiming') return;
    const rad = (deltaDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const nx = this.aimDirXZ.x * cos + this.aimDirXZ.z * sin;
    const nz = -this.aimDirXZ.x * sin + this.aimDirXZ.z * cos;
    this.aimDirXZ.set(nx, 0, nz).normalize();
    this.alignGolferToBallAndAim(false);
    this.updateSetupArrows();
    // Always instant O(1) geometric update first -> ZERO raycast lag on click, key, or drag!
    const estLen = this.predictedCarryM || PGA_TOUR_CLUBS[this.clubIndex].carryM;
    this.predictedLandingPos.set(
      this.ballState.pos.x + this.aimDirXZ.x * estLen,
      this.pinPos.y,
      this.ballState.pos.z + this.aimDirXZ.z * estLen,
    );
    this.previewDirty = true;
    this.lastPreviewSimMs = performance.now();
    if (!fastDrag) {
      this.pushHudSnapshot(true);
    } else {
      this.pushHudSnapshot(false);
    }
  }

  public adjustLaunchHeightDeg(deltaDeg: number, continuous = false): void {
    if (!this.isInSetupPhase()) return;
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    if (club.category === 'putter') return;
    let nextDelta = Math.max(-5, Math.min(6, this.launchHeightDeltaDeg + deltaDeg));
    // Prevent dragging the aiming/loft arrow downward into an uphill ground slope!
    if (deltaDeg < 0) {
      const aimYaw = Math.atan2(this.aimDirXZ.x, this.aimDirXZ.z);
      const minClearDeg = this.computeMinArrowClearanceDeg(aimYaw, false);
      const testShape: ShotShapeMode = nextDelta >= 1.5 ? 'high' : nextDelta <= -1.5 ? 'low' : 'standard';
      const testLaunch = computeActualLaunchDeg(club, nextDelta, testShape);
      if (testLaunch < minClearDeg) {
        // Clamp cleanly right above the terrain slope while still allowing upward adjustments!
        const currLaunch = computeActualLaunchDeg(club, this.launchHeightDeltaDeg, this.shotShape);
        if (currLaunch <= minClearDeg) {
          nextDelta = this.launchHeightDeltaDeg;
        } else {
          nextDelta = Math.min(this.launchHeightDeltaDeg, nextDelta + (minClearDeg - testLaunch) * 0.45);
        }
      }
    }
    this.launchHeightDeltaDeg = Math.max(-5, Math.min(6, nextDelta));
    this.shotShape = this.launchHeightDeltaDeg >= 1.5 ? 'high' : this.launchHeightDeltaDeg <= -1.5 ? 'low' : 'standard';
    // Instant 100 FPS WebGL 3D Height Arrow update — ZERO synchronous raycasts, throttled React HUD during drag!
    this.updateSetupArrows();
    this.previewDirty = true;
    this.lastPreviewSimMs = performance.now();
    if (!continuous) {
      golfAudio.playUiClick(560 + this.launchHeightDeltaDeg * 24);
      this.pushHudSnapshot(true);
    } else {
      this.pushHudSnapshot(false);
    }
  }

  public cycleClub(delta: number): void {
    if (!this.isInSetupPhase()) return;
    const next = (this.clubIndex + delta + PGA_TOUR_CLUBS.length) % PGA_TOUR_CLUBS.length;
    this.clubIndex = next;
    golfAudio.playUiClick(610);

    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const prevCamMode = this.cameraMode;
    if (club.category === 'putter') {
      this.cameraMode = 'putting';
      this.launchHeightDeltaDeg = 0;
      this.shotShape = 'standard';
      this.shotCurveMode = 'straight';
      this.shotCurveSelecting = false;
      this.shotCurveSweep01 = 0;
      this.shotCurveLockedAmount = 0;
      if (this.isPlayerOnGreen()) {
        this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
        this.greenGrid.setVisible(true);
        this.greenGrid.setBeadsVisible(this.ballGridVisible);
      } else {
        this.greenGrid.setVisible(false);
        this.greenGrid.setBeadsVisible(false);
      }
      if (this.phase === 'setup_height') this.phase = 'aiming';
      if (prevCamMode !== 'putting') golfAudio.playCameraZoom('in');
    } else if (this.cameraMode === 'putting') {
      this.cameraMode = 'address';
      golfAudio.playCameraZoom('out');
    }

    this.updateShotPreview();
    this.pushHudSnapshot(true);
  }

  /**
   * Live in-flight backspin decision mechanic:
   * ONLY active on shots struck from >= 100m away, and ONLY once the ball is within 50m of
   * landing on the green (before 1st bounce)! Scroll backward (+) or forward (−) to dial
   * the optimal backspin amount — locked automatically the moment the ball lands!
   */
  public adjustBackspin(delta01: number): void {
    if (this.phase !== 'flight' || !this.backspinEligible || !this.backspinWindowActive || this.ballState.hasBounced) {
      return;
    }
    const next = Math.max(0, Math.min(1, Math.round((this.userBackspin01 + delta01) * 20) / 20));
    if (next !== this.userBackspin01) {
      const delta = next - this.userBackspin01;
      this.userBackspin01 = next;
      this.ballState.userBackspin01 = next;

      // Inject or remove real-time backspin angular velocity directly on the flying ball's 3D spin vector!
      if (Math.abs(delta) > 1e-4) {
        const horizVel = new Vector3(this.ballState.vel.x, 0, this.ballState.vel.z);
        const fwd = horizVel.lengthSquared() > 0.2 ? horizVel.normalize() : this.aimDirXZ;
        const right = Vector3.Cross(Vector3.Up(), fwd).normalize();
        const extraRadS = delta * 3800 * ((2 * Math.PI) / 60);
        this.ballState.spinRadS.addInPlace(right.scale(-extraRadS));
        // Blend glowing shot tracer toward electric gold-magenta proportional to dialed backspin!
        this.tracerMat.emissiveColor.set(
          1.0,
          0.89 - next * 0.57,
          0.48 + next * 0.40,
        );
      }

      golfAudio.playUiClick(540 + next * 400);
      this.pushHudSnapshot(true);
    }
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

  public toggleCameraPullback(): void {
    if (this.phase === 'loading' || this.phase === 'menu' || this.phase === 'flyover') return;
    if (this.pullbackActive) {
      this.pullbackActive = false;
      golfAudio.playCameraZoom('in');
    } else {
      // Ensure we are on address or putting camera so pullback zooms smoothly straight out from shot view
      // and stays pulled back until the user clicks the pullback button again!
      if (
        this.cameraMode === 'scout' ||
        this.cameraMode === 'green_inspect' ||
        this.cameraMode === 'green_orbit' ||
        this.cameraMode === 'map_overhead'
      ) {
        this.mapInspectTarget = null;
        this.mapInspectTimer = 0;
        this.mapInspectTip = null;
        const isPutt = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
        this.cameraMode = isPutt ? 'putting' : 'address';
      }
      this.pullbackActive = true;
      golfAudio.playCameraZoom('out');
    }
    this.pushHudSnapshot(true);
  }

  public toggleGreenOrbit(): void {
    if (!this.isInSetupPhase()) return;
    if (this.cameraMode === 'map_overhead') {
      this.mapInspectTarget = null;
      this.mapInspectTimer = 0;
      this.mapInspectTip = null;
    }
    if (this.cameraMode === 'green_orbit') {
      const isPutt = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
      this.cameraMode = isPutt ? 'putting' : 'address';
      golfAudio.playCameraZoom('in');
    } else {
      this.cameraMode = 'green_orbit';
      golfAudio.playCameraZoom('orbit');
    }
    this.pushHudSnapshot(true);
  }

  public toggleCameraScout(): void {
    if (!this.isInSetupPhase()) return;
    if (
      this.cameraMode === 'scout' ||
      this.cameraMode === 'green_inspect' ||
      this.cameraMode === 'green_orbit' ||
      this.cameraMode === 'map_overhead'
    ) {
      this.mapInspectTarget = null;
      this.mapInspectTimer = 0;
      this.mapInspectTip = null;
      const isPutt = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
      this.cameraMode = isPutt ? 'putting' : 'address';
      golfAudio.playCameraZoom('in');
    } else {
      this.cameraMode = 'scout';
      golfAudio.playCameraZoom('out');
    }
    this.pushHudSnapshot(true);
  }

  public cancelMapInspect(playAudio = true): void {
    if (this.cameraMode !== 'map_overhead' && !this.mapInspectTip) return;
    this.mapInspectTarget = null;
    this.mapInspectTimer = 0;
    this.mapInspectTip = null;
    if (this.cameraMode === 'map_overhead') {
      const isPutt = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
      this.cameraMode = isPutt ? 'putting' : 'address';
      if (playAudio) golfAudio.playCameraZoom('in');
    }
    this.pushHudSnapshot(true);
  }

  /**
   * Clicking any area on the circular Hole Minimap swoops the camera directly overhead
   * looking straight down at that exact spot, shows a concise caddie tip for key areas,
   * and automatically glides back to shot view after a few seconds!
   */
  public inspectMapArea(worldX: number, worldZ: number): void {
    if (!this.isInSetupPhase() || !Number.isFinite(worldX) || !Number.isFinite(worldZ)) return;

    const sample = this.sampleTerrain(worldX, worldZ, 48);
    const groundY = sample.hit ? sample.y : this.waterLevelY;
    let surface = sample.hit ? sample.surface : 'water';

    // Generous 3.5m neighborhood check for small key features like the bunker or bridge!
    if (surface === 'rough' || surface === 'banks') {
      const offsets = [
        [2.6, 0],
        [-2.6, 0],
        [0, 2.6],
        [0, -2.6],
      ];
      for (const [ox, oz] of offsets) {
        const ns = this.sampleTerrain(worldX + ox, worldZ + oz, 48);
        if (ns.hit && (ns.surface === 'bunker' || ns.surface === 'green' || ns.surface === 'bridge')) {
          surface = ns.surface;
          break;
        }
      }
    }

    const distToPin = Math.hypot(worldX - this.pinPos.x, worldZ - this.pinPos.z);
    const distToTee = Math.hypot(worldX - this.teePos.x, worldZ - this.teePos.z);
    const dzPos = this.hazardStakesAndDropZone?.dropZonePos;
    const distToDropZone = dzPos ? Math.hypot(worldX - dzPos.x, worldZ - dzPos.z) : Infinity;

    let badge = 'COURSE VIEW';
    let title = `AREA OVERVIEW`;
    let tip = 'Direct overhead view — click BACK or wait to return to shot view.';
    let accent: MapInspectTip['accent'] = 'cyan';
    let altM = 164;
    let focusX = worldX;
    let focusZ = worldZ;
    let focusY = groundY;

    if (surface === 'green' || surface === 'fringe' || distToPin <= 13.5) {
      badge = 'ISLAND GREEN';
      title = `Putting Green Target`;
      tip = 'Aim for the heart of the green — approaches stick softly, and scroll wheel adds extra backspin.';
      accent = 'green';
      altM = 158;
    } else if (distToDropZone <= 9.5 && dzPos) {
      badge = 'DROP ZONE';
      title = `Rule 17 Dropping Zone`;
      tip = 'Water shots near the island drop here (+1 penalty) for a clean wedge pitch onto the green.';
      accent = 'amber';
      altM = 156;
      focusX = dzPos.x;
      focusY = dzPos.y;
      focusZ = dzPos.z;
    } else if (surface === 'bunker') {
      badge = 'SAND BUNKER';
      title = `Guarding Sand Bunker`;
      tip = 'Deep raked sand guarding the approach — use Sand Wedge with extra loft to clear the lip cleanly.';
      accent = 'gold';
      altM = 158;
    } else if (surface === 'bridge') {
      badge = 'FOOTBRIDGE';
      title = 'Wallace Creek Bridge';
      tip = 'Timber crossing to the island — keep approaches well clear and carry safely onto the green.';
      accent = 'amber';
      altM = 158;
    } else if (surface === 'tee' || distToTee <= 11.5) {
      badge = 'TEE BOX';
      title = `Hole ${this.currentHole.number} Tee · ${this.holeDistanceM}M Par ${this.currentHole.par}`;
      tip = 'Elevated tee plays downhill — read the wind arrow and shape a Draw or Fade if needed.';
      accent = 'green';
      altM = 160;
    } else if (surface === 'water' || surface === 'banks') {
      badge = 'WATER HAZARD';
      title = `Wallace Creek Water Hazard`;
      tip = 'Penalty water surrounds the islands — check carry distance, wind speed, and elevation before swinging.';
      accent = 'cyan';
      altM = 168;
    } else {
      badge = surface === 'fairway' ? 'FAIRWAY' : 'ROUGH & HILLS';
      title = surface === 'fairway' ? 'Fairway Landing Area' : 'Rough & Coastal Slope';
      tip = 'Pick a smart landing target clear of thick rough & tree lines for a clean approach into the green.';
      accent = 'green';
      altM = 164;
    }

    const finalDistFromTee = Math.round(Math.hypot(focusX - this.teePos.x, focusZ - this.teePos.z));
    const finalDistToPin = Math.round(Math.hypot(focusX - this.pinPos.x, focusZ - this.pinPos.z));
    const finalDistFromBall = Math.round(Math.hypot(focusX - this.ballState.pos.x, focusZ - this.ballState.pos.z));

    this.mapInspectTarget = new Vector3(focusX, Math.max(this.waterLevelY + 0.1, focusY), focusZ);
    this.mapInspectAltM = altM;
    this.mapInspectTimer = 5.5;
    this.mapInspectTip = {
      badge,
      title,
      tip,
      accent,
      worldXZ: { x: focusX, z: focusZ },
      distFromTeeM: finalDistFromTee,
      distToPinM: finalDistToPin,
      distFromBallM: finalDistFromBall,
    };
    this.cameraMode = 'map_overhead';
    golfAudio.playCameraZoom('out');
    this.pushHudSnapshot(true);
  }

  private isPlayerOnGreen(): boolean {
    return (
      this.phase !== 'loading' &&
      this.phase !== 'menu' &&
      this.phase !== 'holed' &&
      !this.ballState.inWater &&
      !this.ballState.outOfBounds &&
      this.ballState.surface === 'green'
    );
  }

  public toggleGreenGrid(): void {
    if (!this.isPlayerOnGreen()) {
      this.greenGrid.setVisible(false);
      this.greenGrid.setBeadsVisible(false);
      this.pushHudSnapshot(true);
      return;
    }
    golfAudio.playUiClick(660);
    if (!this.greenGrid.isVisible()) {
      this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
      this.greenGrid.setVisible(true);
    } else {
      this.greenGrid.setVisible(false);
    }
    this.pushHudSnapshot(true);
  }

  public toggleBallGrid(): void {
    if (!this.isPlayerOnGreen()) {
      this.greenGrid.setVisible(false);
      this.greenGrid.setBeadsVisible(false);
      this.pushHudSnapshot(true);
      return;
    }
    golfAudio.playUiClick(710);
    this.ballGridVisible = !this.ballGridVisible;
    if (this.ballGridVisible) {
      this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
      this.greenGrid.setBeadsVisible(true);
    } else {
      this.greenGrid.setBeadsVisible(false);
    }
    this.pushHudSnapshot(true);
  }

  public setWind(speedMs: number, dirDeg: number): void {
    this.windSpeedMs = Math.max(0, Math.min(14, speedMs));
    this.windDirDeg = ((dirDeg % 360) + 360) % 360;
    golfAudio.setAmbientWindSpeed(this.windSpeedMs);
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
    this.syncSunFlareToCamera();
    this.turfImpactFx.update(dt, this.sunLight.direction, this.camera.position, this.getWindVecXZ());
    this.flyingGolfTee.update(dt, this.sampleTerrain);
    for (const rt of this.holeRuntimes.values()) {
      rt.hazardStakesAndDropZone?.update(this.elapsedTotal);
    }
    if (this.glowArrowShaderMat) {
      this.glowArrowShaderMat.setFloat('uTime', this.elapsedTotal);
    }
    if (this.softCloudShaderMat) {
      this.softCloudShaderMat.setFloat('uTime', this.elapsedTotal);
      this.softCloudShaderMat.setVector3('uCameraPos', this.camera.position);
      this.softCloudShaderMat.setVector3('uSunDir', this.sunLight.direction);
    }
    this.tickShotIndicators(dt);
    // Constant smooth slow HDRI sky cloud drift loop across ALL HDRI presets (sun shadows stay rock-solid!)
    this.skyDriftRad = (this.skyDriftRad + dt * 0.0085) % (Math.PI * 2);
    if (this.skybox) {
      this.skybox.rotation.y = (this.lighting.sunAzimuthDeg * Math.PI) / 180 + this.skyDriftRad;
    }
    if (this.stylizedWater) {
      const autoHoriz = this.cachedAutoFogColor;
      this.coastalSeaScenery?.updateHorizonColor(autoHoriz);
      this.distantBirdFlocks?.update(dt, this.camera.position);
      this.stylizedWater.update(
        this.elapsedTotal,
        this.sunLight.direction,
        this.camera.position,
        this.scene.fogColor,
        this.postProcess.fogEnabled ? this.postProcess.fogDensity : 0,
        autoHoriz,
      );
    }

    // Subtle pulsing on landing ring & flag breeze
    if (this.landingRing.isVisible) {
      const pulse = 1.0 + Math.sin(this.elapsedTotal * 4.5) * 0.08;
      this.landingRing.scaling.set(pulse, 1, pulse);
    }
    // Caddy flagstick tending: keep flag IN the cup by default; ONLY pull it out during a putt
    // when the rolling ball is approaching on a makeable line toward the hole, then lower it right back in!
    const isRollingPutt =
      this.phase === 'flight' &&
      this.ballState.active &&
      PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
    if (isRollingPutt) {
      const toPinX = this.pinPos.x - this.ballState.pos.x;
      const toPinZ = this.pinPos.z - this.ballState.pos.z;
      const distToPin = Math.hypot(toPinX, toPinZ);
      const vx = this.ballState.vel.x;
      const vz = this.ballState.vel.z;
      const spd = Math.hypot(vx, vz);
      if (distToPin < 1.9 && spd > 0.06) {
        const invSpd = 1 / spd;
        const dirX = vx * invSpd;
        const dirZ = vz * invSpd;
        const invDist = distToPin > 1e-4 ? 1 / distToPin : 0;
        const approachCos = (toPinX * dirX + toPinZ * dirZ) * invDist;
        const perpMissM = Math.abs(toPinX * dirZ - toPinZ * dirX);
        const headingIntoCup =
          (approachCos > 0.72 && perpMissM <= 0.34) || (distToPin < 0.38 && approachCos > 0.25);
        if (headingIntoCup) {
          this.flagPullHoldSec = Math.max(this.flagPullHoldSec, 0.55);
        }
      }
    } else if (this.phase === 'loading' || this.phase === 'menu' || this.phase === 'flyover') {
      this.flagPullHoldSec = 0;
    }

    if (this.flagPullHoldSec > 0) {
      this.flagPullHoldSec = Math.max(0, this.flagPullHoldSec - dt);
    }

    const wantFlagOut = this.flagPullHoldSec > 0;
    for (const [hNum, rt] of this.holeRuntimes) {
      if (rt.animatedFlagstick) {
        rt.animatedFlagstick.setLift(hNum === this.currentHole.number && wantFlagOut ? 2.4 : 0);
        rt.animatedFlagstick.update(this.elapsedTotal, this.windSpeedMs, this.windDirDeg, this.camera.position);
      }
    }
    if (!this.animatedFlagstick && this.flagNode) {
      this.flagNode.position.y = this.flagBasePos.y + (wantFlagOut ? 2.2 : 0);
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

    // Ultra-lightweight volumetric cumulus fly-by clouds ONLY on the Main Menu (0 draw calls during play!)
    this.menuFlybyClouds.update(dt, this.camera, this.phase === 'menu');

    this.pushHudSnapshot(false);
  }

  private tickMenu(dt: number): void {
    // Ensure any trees/boulders clipped during a prior tight rough shot are 100% visible in the menu panorama!
    for (let i = 0; i < this.occludableProps.length; i++) {
      const m = this.occludableProps[i].mesh;
      if (!m.isVisible || m.visibility < 1) {
        m.isVisible = true;
        m.visibility = 1;
      }
    }
    // Gentle scenic alpine panorama overlooking Hole 1 valley, creek, bridge & green
    const idleWaggle = MIXAMO_T_ADDRESS + (Math.sin(this.elapsedTotal * 1.4) * 0.5 + 0.5) * 0.025;
    this.scrubGolferToSeconds(idleWaggle);

    const mid = Vector3.Lerp(this.teePos, this.pinPos, 0.52);
    const holeDist = Math.max(40, Math.hypot(this.pinPos.x - this.teePos.x, this.pinPos.z - this.teePos.z));
    const sway = Math.sin(this.elapsedTotal * 0.22);
    const orbitAngle = sway * 0.38;
    const baseOffset = this.teePos.subtract(mid);
    const cosA = Math.cos(orbitAngle);
    const sinA = Math.sin(orbitAngle);
    const rotX = baseOffset.x * cosA - baseOffset.z * sinA;
    const rotZ = baseOffset.x * sinA + baseOffset.z * cosA;
    const menuElev = Math.max(
      this.teePos.y + 10.5,
      mid.y + Math.min(34, 19.5 + Math.max(0, holeDist - 150) * 0.08),
    );

    const desiredPos = new Vector3(
      mid.x + rotX * 0.88,
      menuElev + Math.sin(this.elapsedTotal * 0.35) * 1.4,
      mid.z + rotZ * 0.88,
    );
    const desiredTarget = Vector3.Lerp(mid, this.pinPos, 0.35).add(new Vector3(0, 1.2, 0));

    const k = Math.min(1, dt * 2.4);
    this.applyIdealCameraSafety(desiredPos, desiredTarget, true);
    Vector3.LerpToRef(this.camPosCurrent, desiredPos, k, this.camPosCurrent);
    this.clampCameraAboveFloor(this.camPosCurrent, true);
    Vector3.LerpToRef(this.camTargetCurrent, desiredTarget, k, this.camTargetCurrent);
    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);
  }

  private tickFlyover(dt: number): void {
    this.flyoverTime += dt;
    // Stage 1 (0..3.6s): Cinematic glide from Tee Box down the valley to the Green orbit entry point
    // Stage 2 (3.6..8.0s): Smooth single 360° circle around the island putting green
    // Finish (8.0s): Crisp broadcast cut straight back to the golfer's shot view!
    const toPin = new Vector3(this.pinPos.x - this.teePos.x, 0, this.pinPos.z - this.teePos.z);
    const holeDist = Math.max(12, toPin.length());
    const fwd = toPin.scale(1 / holeDist);
    const right = Vector3.Cross(Vector3.Up(), fwd).normalize();

    const glideDur = holeDist > 200 ? 4.8 : 3.6;
    const orbitDur = 4.4;
    const totalDur = glideDur + orbitDur;

    const orbitRadius = 18.5;
    const orbitBaseHeight = 10.4;
    // Orbit starts right on the tee-facing side of the green so Stage 1 -> Stage 2 handoff is 100% seamless!
    const startAngle = Math.atan2(this.teePos.z - this.pinPos.z, this.teePos.x - this.pinPos.x);
    const orbitEntry = new Vector3(
      this.pinPos.x + Math.cos(startAngle) * orbitRadius,
      this.pinPos.y + orbitBaseHeight,
      this.pinPos.z + Math.sin(startAngle) * orbitRadius,
    );
    const pinTarget = new Vector3(this.pinPos.x, this.pinPos.y + 0.75, this.pinPos.z);

    if (this.flyoverTime < glideDur) {
      const u = Math.max(0, Math.min(1, this.flyoverTime / glideDur));
      // Smooth S-curve acceleration out of the tee box into the green orbit
      const ease = u * u * (3 - 2 * u);
      const p0 = this.teePos
        .subtract(fwd.scale(8.5))
        .add(right.scale(2.4))
        .add(new Vector3(0, 6.4, 0));
      const p1 = Vector3.Lerp(this.teePos, this.pinPos, 0.36)
        .add(right.scale(10.5))
        .add(new Vector3(0, Math.max(this.teePos.y, this.pinPos.y) - this.teePos.y + 15.5, 0));
      const p2 = Vector3.Lerp(this.teePos, this.pinPos, 0.74)
        .add(right.scale(7.5))
        .add(new Vector3(0, 12.2, 0));

      // Cubic Bezier evaluation from Tee Box -> Green Orbit Entry
      const inv = 1 - ease;
      const w0 = inv * inv * inv;
      const w1 = 3 * inv * inv * ease;
      const w2 = 3 * inv * ease * ease;
      const w3 = ease * ease * ease;
      this.camPosCurrent.set(
        p0.x * w0 + p1.x * w1 + p2.x * w2 + orbitEntry.x * w3,
        p0.y * w0 + p1.y * w1 + p2.y * w2 + orbitEntry.y * w3,
        p0.z * w0 + p1.z * w1 + p2.z * w2 + orbitEntry.z * w3,
      );

      const midLook = Vector3.Lerp(this.teePos, this.pinPos, 0.55).add(new Vector3(0, 1.0, 0));
      Vector3.LerpToRef(midLook, pinTarget, Math.min(1, ease * 1.15), this.camTargetCurrent);
      this.clampCameraAboveFloor(this.camPosCurrent, true);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      return;
    }

    if (this.flyoverTime < totalDur) {
      const u = Math.max(0, Math.min(1, (this.flyoverTime - glideDur) / orbitDur));
      // Full 360° (2π) smooth orbit once around the island green!
      const angle = startAngle + u * Math.PI * 2;
      const rad = orbitRadius + Math.sin(u * Math.PI * 2) * 1.4;
      const h = orbitBaseHeight + Math.sin(u * Math.PI) * 2.1;
      this.camPosCurrent.set(
        this.pinPos.x + Math.cos(angle) * rad,
        this.pinPos.y + h,
        this.pinPos.z + Math.sin(angle) * rad,
      );
      this.clampCameraAboveFloor(this.camPosCurrent, true);
      this.camTargetCurrent.copyFrom(pinTarget);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      return;
    }

    // Crisp broadcast cut straight back to the golfer's shot view!
    this.skipFlyover();
  }

  private tickAiming(dt: number): void {
    // Ultra-responsive spring-damped glide (near-instant 1:1 on touchscreens, silky precision on desktop mouse!)
    const followK = 1 - Math.exp(-(this.isTouchDrag ? 44 : 26) * dt);
    if (Math.abs(this.pendingAimDeltaDeg) > 0.002) {
      const step = this.pendingAimDeltaDeg * followK;
      this.pendingAimDeltaDeg -= step;
      this.adjustAimDeg(step, true);
    } else if (this.pendingAimDeltaDeg !== 0) {
      this.adjustAimDeg(this.pendingAimDeltaDeg, true);
      this.pendingAimDeltaDeg = 0;
    }

    if (Math.abs(this.pendingHeightDeltaDeg) > 0.002) {
      const stepH = this.pendingHeightDeltaDeg * followK;
      this.pendingHeightDeltaDeg -= stepH;
      this.adjustLaunchHeightDeg(stepH, true);
    } else if (this.pendingHeightDeltaDeg !== 0) {
      this.adjustLaunchHeightDeg(this.pendingHeightDeltaDeg, true);
      this.pendingHeightDeltaDeg = 0;
    }

    // Debounced exact minimap preview (only 220ms AFTER user finishes aiming/adjusting -> ZERO stutter!)
    if (!this.isDragging && this.previewDirty && performance.now() - this.lastPreviewSimMs > 220) {
      this.previewDirty = false;
      this.alignGolferToBallAndAim(true);
      this.updateShotPreview();
    }

    // Live 1-Click Draw (Center -> Left) / Fade (Center -> Right) Curve Bar smooth sweep!
    if (this.shotCurveSelecting && this.shotCurveMode !== 'straight') {
      const curveSweepSpeed = 1.12;
      this.shotCurveSweep01 += this.shotCurveSweepDir * curveSweepSpeed * dt;
      if (this.shotCurveSweep01 >= 1.0) {
        this.shotCurveSweep01 = 1.0;
        this.shotCurveSweepDir = -1;
      } else if (this.shotCurveSweep01 <= 0.06) {
        this.shotCurveSweep01 = 0.06;
        this.shotCurveSweepDir = 1;
      }
    }

    // Gentle pulse on the 4 golden compass cardinal ticks
    if (this.directionArrowRoot.isEnabled()) {
      const pulse = 1.0 + Math.sin(this.elapsedTotal * 3.4) * 0.06;
      for (let i = 0; i < this.directionChevrons.length; i++) {
        this.directionChevrons[i].scaling.set(pulse, pulse, 0.22);
      }
    }

    // Subtle golfer idle breathing at address
    const idleWaggle = MIXAMO_T_ADDRESS + (Math.sin(this.elapsedTotal * 1.9) * 0.5 + 0.5) * 0.025;
    this.scrubGolferToSeconds(idleWaggle);
    this.updateCameraSmooth(dt);
  }

  private tickBackswing(dt: number): void {
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const sweepSpeed = club.category === 'putter' ? 0.68 : 0.88;
    this.meterPower01 += this.meterPowerDir * sweepSpeed * dt;

    if (this.meterPower01 >= 1.04) {
      this.meterPower01 = 1.04;
      this.meterPowerDir = -1;
    } else if (this.meterPower01 <= 0.04 && this.meterPowerDir < 0) {
      // Player let meter fall all the way back → cancel cleanly to aiming
      this.phase = 'aiming';
      this.meterPower01 = 0;
      this.meterPointerU = ARC_SWEET_U;
      this.updateSetupArrows();
      this.pushHudSnapshot(true);
      return;
    }

    this.meterPointerU = powerToArcU(this.meterPower01);

    if (this.swingStyle === 'flow') {
      // Flow Hit: golfer stays poised & focused at address until ALL 3 clicks finish!
      const calmAddress = MIXAMO_T_ADDRESS + (Math.sin(this.elapsedTotal * 2.2) * 0.5 + 0.5) * 0.014;
      this.scrubGolferToSeconds(calmAddress);
    } else {
      // Classic (Default): Real-time Mixamo backswing synced proportionally to current power gauge!
      const isPutt = club.category === 'putter';
      const backAmp = isPutt ? 0.22 * this.meterPower01 : 0.16 + 0.84 * Math.min(1, this.meterPower01);
      const targetSec = MIXAMO_T_ADDRESS + (MIXAMO_T_BACKSWING_MAX - MIXAMO_T_ADDRESS) * backAmp;
      this.scrubGolferToSeconds(targetSec);
    }
    this.updateCameraSmooth(dt);
  }

  private tickAccuracy(dt: number): void {
    // Seamless continuous leftward return from locked power mark through SWEET_U (0.16) to ARC_MIN_U (0.02)!
    this.meterPointerU -= this.meterAccuracyReturnSpeedU * dt;
    this.meterAccuracyPos = Math.max(-1, Math.min(1, (this.meterPointerU - ARC_SWEET_U) / 0.14));

    if (this.swingStyle === 'flow') {
      // Flow Hit: golfer stays ready over the ball waiting for Click 3 to lock accuracy!
      const readyCoil = MIXAMO_T_ADDRESS + (Math.sin(this.elapsedTotal * 2.8) * 0.5 + 0.5) * 0.012;
      this.scrubGolferToSeconds(readyCoil);
    } else {
      // Classic (Default): Golfer HOLDS poised calmly at the top of the backswing until Click 3 — ZERO premature jerk!
      const lockedPower = this.meterLockedPower01 ?? 0.85;
      const isPutt = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
      const peakScale = isPutt ? 0.22 * lockedPower : 0.18 + 0.82 * Math.min(1, lockedPower);
      const peakSec = MIXAMO_T_ADDRESS + (MIXAMO_T_BACKSWING_MAX - MIXAMO_T_ADDRESS) * peakScale;
      const subtleHoldCoil = Math.sin(this.elapsedTotal * 3.0) * 0.006;
      this.scrubGolferToSeconds(peakSec + subtleHoldCoil);
    }

    if (this.meterPointerU <= ARC_MIN_U) {
      this.meterPointerU = ARC_MIN_U;
      this.commitDownswing(-0.92);
    }
    this.updateCameraSmooth(dt);
  }

  private tickDownswing(dt: number): void {
    const club = PGA_TOUR_CLUBS[this.clubIndex];

    if (this.flowSwingStage !== 'none') {
      this.flowStageElapsed += dt;
      if (this.flowSwingStage === 'backswing') {
        const u = Math.min(1, this.flowStageElapsed / Math.max(0.12, this.flowBackswingDurSec));
        // Smooth athletic backswing ease-in-out right up to the user's clicked power height!
        const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        this.swingAnimSec = MIXAMO_T_ADDRESS + (this.flowBackswingPeakSec - MIXAMO_T_ADDRESS) * ease;
        this.scrubGolferToSeconds(this.swingAnimSec);
        if (u >= 1) {
          this.flowSwingStage = 'pause';
          this.flowStageElapsed = 0;
        }
      } else if (this.flowSwingStage === 'pause') {
        // Brief 0.055s natural tour-tempo coil at the top of backswing before unleashing downswing
        this.scrubGolferToSeconds(this.flowBackswingPeakSec);
        if (this.flowStageElapsed >= 0.055) {
          this.flowSwingStage = 'downswing';
          this.flowStageElapsed = 0;
        }
      } else if (this.flowSwingStage === 'downswing') {
        const u = Math.min(1, this.flowStageElapsed / Math.max(0.10, this.flowDownswingDurSec));
        // Accelerating quadratic whip into impact!
        const accel = u * u;
        if (this.flowUseShortArc) {
          // Partial pitch / chip / putt: whip cleanly back down along the exact partial backswing arc into the ball!
          this.swingAnimSec = this.flowBackswingPeakSec - (this.flowBackswingPeakSec - MIXAMO_T_ADDRESS) * accel;
        } else {
          // Full swing (>=78% power): clear hips seamlessly through full Mixamo downswing to impact!
          this.swingAnimSec = this.flowBackswingPeakSec + (MIXAMO_T_IMPACT - this.flowBackswingPeakSec) * accel;
        }
        this.scrubGolferToSeconds(this.swingAnimSec);
        if (u >= 1 && !this.impactTriggered) {
          this.impactTriggered = true;
          this.flowSwingStage = 'none';
          this.swingAnimSec = MIXAMO_T_IMPACT;
          this.scrubGolferToSeconds(MIXAMO_T_IMPACT);
          this.launchBallAtImpact();
        }
      }
      this.updateCameraSmooth(dt);
      return;
    }

    // Classic (Default): Smooth, natural tour-tempo downswing from held backswing apex cleanly through impact!
    const downswingRate = club.category === 'putter' ? 1.05 : 1.32;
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

    const startDistToPin = Math.hypot(
      this.pinPos.x - this.ballState.pos.x,
      this.pinPos.z - this.ballState.pos.z,
    );
    this.backspinEligible = startDistToPin >= 100 && club.category !== 'putter';
    this.backspinWindowActive = false;
    this.userBackspin01 = 0;

    this.ballState = launchGolfBall({
      startPos: this.ballState.pos,
      aimDirXZ: this.aimDirXZ,
      club,
      power01: power,
      accuracyOffset: acc,
      shotShape: this.shotShape,
      launchHeightDeltaDeg: this.launchHeightDeltaDeg,
      shotCurveAmount:
        club.category === 'putter' || this.shotCurveMode === 'straight' ? 0 : this.shotCurveLockedAmount,
      userBackspin01: 0,
      lie: this.ballState.surface,
      windVecXZ: this.getWindVecXZ(),
    });

    golfAudio.playClubStrike(club, power, this.lastSafeLie);

    // Next-Gen Parallax Shader Divot + Flying Sod/Grass (all turf lies) OR Bunker Sand Explosion (bunkers)!
    const impactGround = new Vector3(this.lastSafePos.x, this.currentBallGroundY, this.lastSafePos.z);
    this.turfImpactFx.triggerShotImpact(
      impactGround,
      this.currentBallNormal,
      this.aimDirXZ,
      this.lastSafeLie,
      club,
      power,
      this.sunLight.direction,
      this.camera.position,
    );

    // Launch the wooden golf tee dynamically into the air across the camera's sweep (sometimes snapping into 2 pieces!)
    if (this.lastSafeLie === 'tee') {
      this.flyingGolfTee.launchFromImpact(this.aimDirXZ, this.camera.position, power);
    }

    this.clearShotTracer();
    this.greenPitchMarkSpawned = false;
    this.greenOccasionZoomActive = false;
    this.greenOccasionZoomBlend = 0;
    this.mapInspectTarget = null;
    this.mapInspectTimer = 0;
    this.mapInspectTip = null;
    this.camera.fov = this.baseAdaptiveFovRad;
    this.greenGridAutoShownThisShot = false;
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
      this.testTreeCollision,
    );

    // Update live 50m-from-green backspin decision window (ONLY on >=100m shots before 1st bounce!)
    if (this.backspinEligible && !this.ballState.hasBounced) {
      const distToGreenM = Math.hypot(
        this.pinPos.x - this.ballState.pos.x,
        this.pinPos.z - this.ballState.pos.z,
      );
      const nowActive = distToGreenM <= 50;
      if (nowActive !== this.backspinWindowActive) {
        this.backspinWindowActive = nowActive;
        if (nowActive) golfAudio.playUiClick(780);
        this.pushHudSnapshot(true);
      }
    } else if (this.backspinWindowActive) {
      this.backspinWindowActive = false;
      this.pushHudSnapshot(true);
    }

    this.golfBallMesh.position.copyFrom(this.ballState.pos);

    // Update live height-reactive golf ball ground contact shadow (fades cleanly when high, crisp on landing & roll!)
    if (!this.ballState.inWater && !this.ballState.outOfBounds) {
      const gUnder = this.sampleTerrain(this.ballState.pos.x, this.ballState.pos.z, this.ballState.pos.y + 4);
      if (gUnder.hit && gUnder.surface !== 'water') {
        this.contactShadows.updateBallContactShadow(this.ballState.pos, gUnder.y, gUnder.normal, true);
      } else {
        this.contactShadows.updateBallContactShadow(this.ballState.pos, -100, Vector3.Up(), false);
      }
    } else {
      this.contactShadows.updateBallContactShadow(this.ballState.pos, -100, Vector3.Up(), false);
    }

    // Slight visual visibility boost at long camera distances so ball stays super readable
    const camDist = Vector3.Distance(this.camera.position, this.ballState.pos);
    const visScale = Math.max(1.0, Math.min(2.6, 1.0 + (camDist - 8) * 0.04));
    this.golfBallMesh.scaling.setAll(visScale);

    // Continuous fluid TopTracer: appends locked smooth physics samples behind ball with ZERO pulsing or spline whip!
    if (!this.ballState.inWater && !this.ballState.outOfBounds) {
      const tracerPt = this.ballState.rolling
        ? new Vector3(this.ballState.pos.x, this.ballState.pos.y + 0.012, this.ballState.pos.z)
        : this.ballState.pos.clone();
      const minStepSq = this.ballState.rolling ? 0.012 : 0.14; // ~0.11m roll / ~0.37m flight locked samples!
      const lastPt = this.tracerPoints[this.tracerPoints.length - 1];
      if (!lastPt || Vector3.DistanceSquared(lastPt, tracerPt) >= minStepSq) {
        this.tracerPoints.push(tracerPt);
      }
      this.rebuildShotTracerMesh(tracerPt);
    }

    if (events.bounced) {
      golfAudio.playBallBounce(events.bounced.surface, events.bounced.speedMs);
      // Record exact bounce apex point so tracer hugs the bounce sharply without cutting underground!
      this.tracerPoints.push(new Vector3(this.ballState.pos.x, this.ballState.pos.y + 0.014, this.ballState.pos.z));
      if (events.bounced.surface === 'bunker' && events.bounced.speedMs > 2.8) {
        this.turfImpactFx.triggerBunkerLandingPuff(this.ballState.pos, events.bounced.speedMs);
      } else if (events.bounced.surface === 'green') {
        // Smoothly fade in the 3D Green Break Grid the moment the ball lands on the green!
        if (!this.greenGrid.isVisible()) {
          this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
          this.greenGrid.setVisible(true);
          this.greenGrid.setBeadsVisible(this.ballGridVisible);
          this.greenGridAutoShownThisShot = true;
          this.pushHudSnapshot(true);
        }
        if (!this.greenPitchMarkSpawned || !this.greenOccasionZoomActive) {
          const shotDistM = Math.hypot(
            this.ballState.pos.x - this.lastSafePos.x,
            this.ballState.pos.z - this.lastSafePos.z,
          );
          if (shotDistM >= 100 && PGA_TOUR_CLUBS[this.clubIndex].category !== 'putter') {
            this.greenOccasionZoomActive = true;
          }
          // Spawn Next-Gen Parallax Pitch Mark on the green when ball lands from >= 50m out (disappears after 5s)!
          if (!this.greenPitchMarkSpawned && shotDistM >= 50) {
            this.greenPitchMarkSpawned = true;
            const gHit = this.sampleTerrain(this.ballState.pos.x, this.ballState.pos.z, this.ballState.pos.y + 2);
            const impactPt = new Vector3(
              this.ballState.pos.x,
              gHit.hit ? gHit.y : this.ballState.pos.y - BALL_RADIUS_M,
              this.ballState.pos.z,
            );
            const inDir =
              this.ballState.vel.lengthSquared() > 0.25 ? this.ballState.vel : this.aimDirXZ;
            this.turfImpactFx.triggerGreenPitchMark(
              impactPt,
              gHit.hit ? gHit.normal : Vector3.Up(),
              inDir,
              this.sunLight.direction,
              this.camera.position,
            );
          }
        }
      }
    }

    // Also smoothly fade in the Green Break Grid (and occasion zoom for 100m+ approaches) if ball rolls onto the green!
    if (
      !this.ballState.inWater &&
      !this.ballState.outOfBounds &&
      this.ballState.surface === 'green'
    ) {
      if (!this.greenOccasionZoomActive && PGA_TOUR_CLUBS[this.clubIndex].category !== 'putter') {
        const shotDistM = Math.hypot(
          this.ballState.pos.x - this.lastSafePos.x,
          this.ballState.pos.z - this.lastSafePos.z,
        );
        if (shotDistM >= 100) {
          this.greenOccasionZoomActive = true;
        }
      }
      if (!this.greenGrid.isVisible()) {
        this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
        this.greenGrid.setVisible(true);
        this.greenGrid.setBeadsVisible(this.ballGridVisible);
        this.greenGridAutoShownThisShot = true;
        this.pushHudSnapshot(true);
      }
    } else if (this.greenGrid.isVisible() || this.greenGrid.areBeadsVisible()) {
      // Strictly hide Green Grid & Break Dots whenever the ball leaves the green!
      this.greenGrid.setVisible(false);
      this.greenGrid.setBeadsVisible(false);
      this.greenGridAutoShownThisShot = false;
      this.pushHudSnapshot(true);
    }

    if (events.holed) {
      const cupPt = new Vector3(this.pinPos.x, this.pinPos.y + 0.015, this.pinPos.z);
      this.tracerPoints.push(cupPt);
      this.rebuildShotTracerMesh(cupPt);
      this.greenGrid.setVisible(false);
      this.greenGrid.setBeadsVisible(false);
      this.greenGridAutoShownThisShot = false;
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
      let useDropZone = false;
      if (events.waterHazard) {
        const splashPos = events.bounced?.pos ?? new Vector3(this.ballState.pos.x, this.waterLevelY, this.ballState.pos.z);
        this.waterSplashPos = splashPos.clone();
        this.stylizedWater?.triggerSplash(splashPos);
        // Sink ball instantaneously beneath the water surface inside the splash ripples!
        this.ballState.pos.y = this.waterLevelY - 0.5;
        this.golfBallMesh.position.copyFrom(this.ballState.pos);
        this.golfBallMesh.isVisible = false;

        // USGA / R&A Rule 17 + Local Rule Dropping Zone:
        // Use the designated Drop Zone next to the bunker whenever the ball crossed into the water hazard
        // near/past the Drop Zone line (or rolled off the island green into the water — no nearer the hole!).
        // Shots splashed way short in the front valley creek re-hit from the previous lie (stroke & distance).
        const dz = this.hazardStakesAndDropZone;
        if (dz) {
          const distSplashToPin = Math.hypot(splashPos.x - this.pinPos.x, splashPos.z - this.pinPos.z);
          const distDropToPin = Math.hypot(dz.dropZonePos.x - this.pinPos.x, dz.dropZonePos.z - this.pinPos.z);
          useDropZone = distSplashToPin <= distDropToPin + 18.0;
          if (useDropZone) {
            dz.triggerDropHighlight();
          }
        }
      }
      this.pendingWaterDropZone = useDropZone;
      this.greenOccasionZoomActive = false;
      if (this.greenGridAutoShownThisShot) {
        this.greenGrid.setVisible(false);
        this.greenGrid.setBeadsVisible(false);
        this.greenGridAutoShownThisShot = false;
      }
      this.phase = 'settling';
      this.settleTimer = 1.65;
      this.strokeNumber += 1; // +1 penalty stroke
      this.banner = {
        title: events.waterHazard ? (useDropZone ? 'WATER HAZARD — DROP ZONE' : 'WATER HAZARD!') : 'OUT OF BOUNDS!',
        subtitle: events.waterHazard
          ? useDropZone
            ? '+1 Penalty Stroke · Dropped in Drop Zone (Rule 17)'
            : '+1 Penalty Stroke · Re-hitting from previous lie (Rule 17)'
          : '+1 Penalty Stroke · Re-hitting from previous lie (Rule 18)',
        accent: 'red',
      };
      this.bannerTimer = 2.8;
      this.pushHudSnapshot(true);
      return;
    }

    if (events.stopped) {
      const stopPt = new Vector3(this.ballState.pos.x, this.ballState.pos.y + 0.012, this.ballState.pos.z);
      this.tracerPoints.push(stopPt);
      this.rebuildShotTracerMesh(stopPt);
      this.phase = 'settling';
      this.settleTimer = this.greenOccasionZoomActive && this.ballState.surface === 'green' ? 1.7 : 1.25;
      const distPin = Math.hypot(this.pinPos.x - this.ballState.pos.x, this.pinPos.z - this.ballState.pos.z);
      if (this.ballState.surface === 'green') {
        if (!this.greenGrid.isVisible()) {
          this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
          this.greenGrid.setVisible(true);
          this.greenGrid.setBeadsVisible(this.ballGridVisible);
          this.greenGridAutoShownThisShot = true;
        }
        this.banner = {
          title: distPin < 2.2 ? 'STUFFED IT!' : 'ON THE GREEN!',
          subtitle: `${distPin.toFixed(1)} m to the pin`,
          accent: 'green',
        };
        this.bannerTimer = 2.2;
      } else {
        if (this.greenGridAutoShownThisShot) {
          this.greenGrid.setVisible(false);
          this.greenGrid.setBeadsVisible(false);
          this.greenGridAutoShownThisShot = false;
        }
        if (this.ballState.surface === 'bunker') {
          this.banner = {
            title: 'IN THE BUNKER',
            subtitle: `${Math.round(distPin)} m remaining — Sand Wedge ready`,
            accent: 'gold',
          };
          this.bannerTimer = 2.2;
        }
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
      if (this.ballState.inWater && this.pendingWaterDropZone && this.hazardStakesAndDropZone) {
        const dz = this.hazardStakesAndDropZone;
        // Natural slight drop scatter inside the dotted Drop Zone, strictly grounded on dry rough turf (never water!)
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.random() * 0.45;
        const dx = dz.dropZonePos.x + Math.cos(ang) * rad;
        const dzCoord = dz.dropZonePos.z + Math.sin(ang) * rad;
        const gDrop = this.sampleTerrain(dx, dzCoord, dz.dropZonePos.y + 4.0);
        const scatterSafe =
          gDrop.hit && gDrop.surface !== 'water' && gDrop.y > this.waterLevelY + 0.4;
        const dropPos = scatterSafe
          ? new Vector3(dx, gDrop.y + BALL_RADIUS_M, dzCoord)
          : new Vector3(dz.dropZonePos.x, dz.dropZonePos.y + BALL_RADIUS_M, dz.dropZonePos.z);
        this.ballState = createIdleBallState(dropPos, 'rough');
        dz.triggerDropHighlight();
        this.pendingWaterDropZone = false;
      } else if (this.ballState.inWater || this.ballState.outOfBounds) {
        this.pendingWaterDropZone = false;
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
    this.clampCameraAboveFloor(this.camPosCurrent, false);
    Vector3.LerpToRef(this.camTargetCurrent, this.pinPos.add(new Vector3(0, 0.25, 0)), Math.min(1, dt * 4), this.camTargetCurrent);
    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);
  }

  // === TRACKING CAMERAS ===

  private computeIdealCamera(): { pos: Vector3; target: Vector3 } {
    const dir = this.aimDirXZ;
    const right = Vector3.Cross(Vector3.Up(), dir).normalize();

    if (this.cameraMode === 'map_overhead' && this.mapInspectTarget) {
      // Direct bird's-eye top-down overhead view centered directly on the clicked map area!
      // Tiny offset back along hole axis keeps top-down orientation cleanly aligned Tee -> Pin (zero gimbal flip).
      const toPin = new Vector3(this.pinPos.x - this.teePos.x, 0, this.pinPos.z - this.teePos.z);
      const holeFwd = toPin.lengthSquared() > 1 ? toPin.normalize() : dir;
      const focus = this.mapInspectTarget.clone();
      const pos = focus
        .subtract(holeFwd.scale(4.5))
        .add(new Vector3(0, this.mapInspectAltM, 0));
      return { pos, target: focus };
    }

    if (this.cameraMode === 'green_orbit') {
      // Stylish continuous 360° cinematic drone loop orbiting the island putting green, flag & creek!
      const orbitAng = this.elapsedTotal * 0.34;
      const orbitRadius = 18.8 + Math.sin(this.elapsedTotal * 0.25) * 2.0;
      const orbitHeight = 9.8 + Math.sin(this.elapsedTotal * 0.48) * 2.1;
      const pos = new Vector3(
        this.pinPos.x + Math.cos(orbitAng) * orbitRadius,
        this.pinPos.y + orbitHeight,
        this.pinPos.z + Math.sin(orbitAng) * orbitRadius,
      );
      const target = this.pinPos.add(new Vector3(0, 0.75, 0));
      return { pos, target };
    }

    if (this.cameraMode === 'green_inspect') {
      // Close-up macro inspection framing the island putting green stripes & fine-cut PBR fringe!
      const toTee = new Vector3(this.teePos.x - this.pinPos.x, 0, this.teePos.z - this.pinPos.z);
      const backDir = toTee.lengthSquared() > 1 ? toTee.normalize() : dir.scale(-1);
      const rightG = Vector3.Cross(Vector3.Up(), backDir).normalize();
      const focus = this.pinPos.add(backDir.scale(2.8)).add(new Vector3(0, 0.1, 0));
      const pos = this.pinPos.add(backDir.scale(11.5)).add(rightG.scale(3.6)).add(new Vector3(0, 5.2, 0));
      return { pos, target: focus };
    }

    if (this.cameraMode === 'scout') {
      // Unobstructed aerial green-side broadcast view overlooking the entire island green, pin & 3D break grid!
      const toTee = new Vector3(this.teePos.x - this.pinPos.x, 0, this.teePos.z - this.pinPos.z);
      const backDir = toTee.lengthSquared() > 1 ? toTee.normalize() : dir.scale(-1);
      const focus = this.pinPos.add(new Vector3(0, 0.5, 0));
      const pos = this.pinPos.add(backDir.scale(24)).add(new Vector3(0, 18.5, 0));
      return { pos, target: focus };
    }

    if (this.cameraMode === 'putting') {
      const cs = this.cameraSettings;
      const useMob = this.isUsingMobileCameraProfile();
      const pullBack = this.pullbackActive ? cs.pullbackBackM : 0;
      const pullUp = this.pullbackActive ? cs.pullbackUpM : 0;
      const pBack = (useMob ? cs.mobilePuttBackDist : cs.puttBackDist) + pullBack;
      const pHeight = (useMob ? cs.mobilePuttHeightM : cs.puttHeightM) + pullUp;
      const pTargetY = useMob ? cs.mobilePuttTargetY : cs.puttTargetY;
      const pos = this.ballState.pos.subtract(dir.scale(pBack)).add(new Vector3(0, pHeight, 0));
      const target = this.ballState.pos.add(dir.scale(6.8)).add(new Vector3(0, pTargetY, 0));
      return { pos, target };
    }

    // Iconic behind-golfer arcade tee/fairway framing — calibrated independently for Desktop & Mobile via Dev Zone CAM!
    const cosO = Math.cos(this.camYawUserOffset);
    const sinO = Math.sin(this.camYawUserOffset);
    const viewDir = new Vector3(dir.x * cosO + right.x * sinO, 0, dir.z * cosO + right.z * sinO).normalize();
    const viewRight = Vector3.Cross(Vector3.Up(), viewDir).normalize();

    const cs = this.cameraSettings;
    const useMob = this.isUsingMobileCameraProfile();
    const pullBack = this.pullbackActive ? cs.pullbackBackM : 0;
    const pullUp = this.pullbackActive ? cs.pullbackUpM : 0;
    const backDist = (useMob ? cs.mobileShotBackDist : cs.shotBackDist) + pullBack;
    const upDist = (useMob ? cs.mobileShotHeightM : cs.shotHeightM) + pullUp;
    const sideOffset = useMob ? cs.mobileShotSideOffsetM : cs.shotSideOffsetM;
    const targetY = useMob ? cs.mobileShotTargetY : cs.shotTargetY;
    const pos = this.ballState.pos
      .subtract(viewDir.scale(backDist))
      .add(viewRight.scale(sideOffset))
      .add(new Vector3(0, upDist, 0));
    const target = this.ballState.pos.add(viewDir.scale(26)).add(new Vector3(0, targetY, 0));
    return { pos, target };
  }

  private updateCameraSmooth(dt: number): void {
    if (this.cameraMode === 'map_overhead') {
      this.mapInspectTimer -= dt;
      if (this.mapInspectTimer <= 0) {
        this.cancelMapInspect(true);
      }
    }

    const ideal = this.computeIdealCamera();
    const isAerial = this.cameraMode === 'green_orbit' || this.cameraMode === 'map_overhead';
    const focusPt =
      this.cameraMode === 'map_overhead' && this.mapInspectTarget
        ? this.mapInspectTarget
        : this.cameraMode === 'green_orbit'
          ? this.pinPos
          : this.ballState.pos;
    const safePos = isAerial ? ideal.pos.clone() : this.applyTerrainSpringArm(focusPt, ideal.pos);
    this.applyIdealCameraSafety(safePos, focusPt, isAerial);
    // Super-responsive 1:1 camera glide during touch aiming on mobile (zero sluggish rubber-band lag!)
    const trackRate =
      this.cameraMode === 'map_overhead'
        ? 6.0
        : this.cameraMode === 'green_orbit'
          ? 3.6
          : this.isTouchDrag && this.isDragging
            ? 24.0
            : this.isDragging
              ? 14.0
              : 7.5;
    const k = 1 - Math.exp(-trackRate * dt);
    Vector3.LerpToRef(this.camPosCurrent, safePos, k, this.camPosCurrent);
    // Purely monotonic vertical floor clamp AFTER lerp (ZERO horizontal jitter/wobble, ZERO terrain/water clipping!)
    this.clampCameraAboveFloor(this.camPosCurrent, isAerial);
    Vector3.LerpToRef(this.camTargetCurrent, ideal.target, k, this.camTargetCurrent);
    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);
    this.updateCameraObstacleFade(dt, focusPt);
  }

  /**
   * Computes a smooth, continuous C1 vertical floor height at (x, z) so the camera NEVER clips
   * terrain, steep banks, water surface, coastal rocks, or the 3D HOLE 7 sign — with ZERO wobble!
   */
  private computeSmoothCameraFloorY(x: number, z: number, refY: number, highClearance: boolean): number {
    const isPuttSetup = !highClearance && this.cameraMode === 'putting' && this.isInSetupPhase();
    const groundClear = highClearance ? 2.55 : isPuttSetup ? 0.65 : 1.15;
    const waterClear = highClearance ? 3.0 : 2.0;
    const footRad = highClearance ? 1.35 : 0.7;

    let minY = this.hasWaterPlane ? this.waterLevelY + waterClear : -Infinity;

    // Smooth 5-point terrain & water floor check (zero-allocation offset loop!)
    for (let i = 0; i < CAMERA_FLOOR_OFFSETS.length; i++) {
      const [ox, oz] = CAMERA_FLOOR_OFFSETS[i];
      const g = this.sampleTerrain(x + ox * footRad, z + oz * footRad, Math.max(refY + 24, 42));
      if (g.hit) {
        const needed = g.surface === 'water' ? g.y + waterClear : g.y + groundClear;
        if (needed > minY) minY = needed;
      }
    }

    // Smooth feathered radial vertical dome over coastal rocks (purely vertical, zero horizontal snap!)
    if (this.coastalSeaScenery) {
      const rocks = this.coastalSeaScenery.rockFootprints;
      for (let i = 0; i < rocks.length; i++) {
        const rf = rocks[i];
        const innerR = rf.radius + 0.6;
        const outerR = rf.radius + 3.2;
        const dist = Math.hypot(x - rf.x, z - rf.z);
        if (dist < outerR) {
          const t = Math.max(0, Math.min(1, (outerR - dist) / (outerR - innerR)));
          const smooth = t * t * (3 - 2 * t);
          const rockTop = rf.topY + 1.65;
          const rockFloor = minY + (rockTop - minY) * smooth;
          if (rockFloor > minY) minY = rockFloor;
        }
      }
    }

    // Smooth feathered vertical clearance over solid 3D course signs (HOLE 7)
    for (let i = 0; i < this.cameraSolidBoxes.length; i++) {
      const b = this.cameraSolidBoxes[i];
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      const halfX = (b.maxX - b.minX) * 0.5 + 0.7;
      const halfZ = (b.maxZ - b.minZ) * 0.5 + 0.7;
      const dx = Math.max(0, Math.abs(x - cx) - halfX);
      const dz = Math.max(0, Math.abs(z - cz) - halfZ);
      const edgeDist = Math.hypot(dx, dz);
      const feather = 2.0;
      if (edgeDist < feather) {
        const t = 1 - edgeDist / feather;
        const smooth = t * t * (3 - 2 * t);
        const boxTop = b.maxY + 1.05;
        const boxFloor = minY + (boxTop - minY) * smooth;
        if (boxFloor > minY) minY = boxFloor;
      }
    }

    return minY;
  }

  /**
   * Stage A (Pre-Lerp): Lifts ideal camera target smoothly over terrain, water, rocks, signs & sightline ridges.
   * Because this feeds into the exponential camera lerp, every automated move glides smoothly with ZERO wobble!
   */
  private lastIdealSafetyPos = new Vector3(Number.NaN, Number.NaN, Number.NaN);
  private lastIdealSafetyHighClear = false;
  private lastIdealSafetyResultY = Number.NaN;

  private applyIdealCameraSafety(idealPos: Vector3, focusPos?: Vector3, highClearance = false): void {
    // Reuse cached floor height when camera target hasn't shifted > 6cm (eliminates 5-8 raycasts/frame while stationary!)
    if (
      !highClearance &&
      highClearance === this.lastIdealSafetyHighClear &&
      Number.isFinite(this.lastIdealSafetyResultY) &&
      (idealPos.x - this.lastIdealSafetyPos.x) * (idealPos.x - this.lastIdealSafetyPos.x) +
        (idealPos.z - this.lastIdealSafetyPos.z) * (idealPos.z - this.lastIdealSafetyPos.z) < 0.0036
    ) {
      if (idealPos.y < this.lastIdealSafetyResultY) {
        idealPos.y = this.lastIdealSafetyResultY;
      }
      return;
    }

    const floorY = this.computeSmoothCameraFloorY(idealPos.x, idealPos.z, idealPos.y, highClearance);
    if (Number.isFinite(floorY) && idealPos.y < floorY) {
      idealPos.y = floorY;
    }
    this.lastIdealSafetyPos.copyFrom(idealPos);
    this.lastIdealSafetyHighClear = highClearance;
    this.lastIdealSafetyResultY = floorY;

    // Smooth sightline ridge clearance ONLY on idealPos (never snaps camPosCurrent!)
    if (focusPos && highClearance) {
      let extraLift = 0;
      for (const t of [0.25, 0.5, 0.75]) {
        const sx = idealPos.x + (focusPos.x - idealPos.x) * t;
        const sz = idealPos.z + (focusPos.z - idealPos.z) * t;
        const lineY = idealPos.y + (focusPos.y + 0.4 - idealPos.y) * t;
        const gs = this.sampleTerrain(sx, sz, Math.max(lineY + 20, 36));
        if (gs.hit && gs.surface !== 'water' && gs.y + 1.15 > lineY) {
          const needed = (gs.y + 1.15 - lineY) / Math.max(0.25, 1 - t);
          if (needed > extraLift) extraLift = needed;
        }
      }
      if (extraLift > 0) {
        idealPos.y += Math.min(12, extraLift);
      }
    }
  }

  /**
   * Stage B (Post-Lerp): Purely monotonic vertical floor guard on live camPosCurrent.
   * Zero horizontal X/Z snapping = 0 wobble, while guaranteeing the lens NEVER penetrates terrain, water, or rocks!
   */
  private clampCameraAboveFloor(pos: Vector3, highClearance = false): void {
    if (
      highClearance === this.lastNoClipHighClear &&
      Vector3.DistanceSquared(pos, this.lastNoClipCamPos) < 0.0004
    ) {
      return;
    }
    const floorY = this.computeSmoothCameraFloorY(pos.x, pos.z, pos.y, highClearance);
    if (Number.isFinite(floorY) && pos.y < floorY) {
      pos.y = floorY;
    }
    this.lastNoClipCamPos.copyFrom(pos);
    this.lastNoClipHighClear = highClearance;
  }

  /**
   * AAA Spring-Arm Terrain Collision Guard:
   * Probes along the camera arm so hills, steep bunker lips, or creek banks never clip the camera!
   */
  private applyTerrainSpringArm(focusPos: Vector3, desiredPos: Vector3): Vector3 {
    const out = desiredPos.clone();
    // Cache spring-arm raycasts while camera & focus are stationary (<4cm shift -> eliminates 120-200 raycasts/sec!)
    if (
      Number.isFinite(this.lastSpringOutY) &&
      Vector3.DistanceSquared(focusPos, this.lastSpringFocus) < 0.0016 &&
      Vector3.DistanceSquared(desiredPos, this.lastSpringDesired) < 0.0016
    ) {
      out.y = this.lastSpringOutY;
      return out;
    }
    // Keep camera safely above ground at its destination and mid-arm
    const gEnd = this.sampleTerrain(out.x, out.z, Math.max(out.y + 18, 35));
    if (gEnd.hit && out.y < gEnd.y + 1.15) {
      out.y = gEnd.y + 1.15;
    }
    const midX = (focusPos.x + out.x) * 0.5;
    const midZ = (focusPos.z + out.z) * 0.5;
    const midY = (focusPos.y + out.y) * 0.5;
    const gMid = this.sampleTerrain(midX, midZ, Math.max(midY + 14, 30));
    if (gMid.hit && midY < gMid.y + 0.55) {
      out.y += (gMid.y + 0.65 - midY) * 1.4;
    }
    this.lastSpringFocus.copyFrom(focusPos);
    this.lastSpringDesired.copyFrom(desiredPos);
    this.lastSpringOutY = out.y;
    return out;
  }

  /**
   * Bulletproof AAA Camera Sightline Obstacle Clipping:
   * Uses exact 3D Ray-vs-AABB intersection (camera -> golfer/ball) PLUS a 2.35m camera lens clearance
   * guard so ANY pine tree, branch, or boulder blocking the camera or hugging the lens is cleanly clipped out,
   * while peripheral side trees outside the golfer's sightline remain 100% solid!
   */
  private updateCameraObstacleFade(dt: number, focusPos: Vector3): void {
    const props = this.occludableProps;
    if (props.length === 0) return;

    const camPos = this.camera.position;
    // Skip full obstacle sweep when camera & focus are stationary and all fades have finished settling!
    if (
      this.obsFadeSettled &&
      Vector3.DistanceSquared(camPos, this.lastObsCamPos) < 0.0009 &&
      Vector3.DistanceSquared(focusPos, this.lastObsFocusPos) < 0.0009
    ) {
      return;
    }
    this.lastObsCamPos.copyFrom(camPos);
    this.lastObsFocusPos.copyFrom(focusPos);
    let anyChanging = false;
    const goalX = focusPos.x;
    const goalY = focusPos.y + 0.9;
    const goalZ = focusPos.z;
    const segX = goalX - camPos.x;
    const segY = goalY - camPos.y;
    const segZ = goalZ - camPos.z;
    const segLenSq = segX * segX + segY * segY + segZ * segZ;
    if (segLenSq < 0.25) return;
    const segLen = Math.sqrt(segLenSq);

    // Camera horizontal right vector for wide-frustum rock & branch sightline clearance!
    const hLen = Math.hypot(segX, segZ) || 1;
    const rightX = segZ / hLen;
    const rightZ = -segX / hLen;

    const fadeRate = Math.min(1, dt * 16);
    const slabHit = (
      ox: number,
      oy: number,
      oz: number,
      dx: number,
      dy: number,
      dz: number,
      p: OccludableProp,
      pad: number,
    ): boolean => {
      const invX = Math.abs(dx) > 1e-5 ? 1 / dx : 1e9;
      const invY = Math.abs(dy) > 1e-5 ? 1 / dy : 1e9;
      const invZ = Math.abs(dz) > 1e-5 ? 1 / dz : 1e9;

      const tx1 = (p.minX - pad - ox) * invX;
      const tx2 = (p.maxX + pad - ox) * invX;
      let tmin = Math.min(tx1, tx2);
      let tmax = Math.max(tx1, tx2);

      const ty1 = (p.minY - pad - oy) * invY;
      const ty2 = (p.maxY + pad - oy) * invY;
      tmin = Math.max(tmin, Math.min(ty1, ty2));
      tmax = Math.min(tmax, Math.max(ty1, ty2));

      const tz1 = (p.minZ - pad - oz) * invZ;
      const tz2 = (p.maxZ + pad - oz) * invZ;
      tmin = Math.max(tmin, Math.min(tz1, tz2));
      tmax = Math.min(tmax, Math.max(tz1, tz2));

      return tmax >= Math.max(0.0, tmin) && tmin <= 0.94;
    };

    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      let blocked = false;
      const pad = p.isRock ? 0.65 : 0.45;
      const lensClear = p.isRock ? 3.5 : 2.5;
      const lensClearSq = lensClear * lensClear;

      // 1. Camera Lens Proximity Guard: clip ANY tree/boulder intruding close to the camera lens!
      const cx = Math.max(p.minX, Math.min(camPos.x, p.maxX));
      const cy = Math.max(p.minY, Math.min(camPos.y, p.maxY));
      const cz = Math.max(p.minZ, Math.min(camPos.z, p.maxZ));
      const dLensSq =
        (camPos.x - cx) * (camPos.x - cx) +
        (camPos.y - cy) * (camPos.y - cy) +
        (camPos.z - cz) * (camPos.z - cz);

      const aabbCloseOrHit =
        dLensSq < lensClearSq ||
        // Center golfer/ball sightline
        slabHit(camPos.x, camPos.y, camPos.z, segX, segY, segZ, p, pad) ||
        // Lower ball & aiming-arrow sightline
        slabHit(camPos.x, camPos.y - 0.25, camPos.z, segX, segY - 0.85, segZ, p, pad) ||
        // Wide right & left lens-shoulder sightlines (catches huge diagonal boulders slicing across the viewport!)
        (p.isRock &&
          (slabHit(
            camPos.x + rightX * 1.6,
            camPos.y - 0.35,
            camPos.z + rightZ * 1.6,
            segX - rightX * 0.7,
            segY - 0.75,
            segZ - rightZ * 0.7,
            p,
            pad,
          ) ||
            slabHit(
              camPos.x - rightX * 1.6,
              camPos.y - 0.35,
              camPos.z - rightZ * 1.6,
              segX + rightX * 0.7,
              segY - 0.75,
              segZ + rightZ * 0.7,
              p,
              pad,
            )));

      if (aabbCloseOrHit) {
        if (p.isRock && p.radius > 14) {
          // For wide/merged multi-boulder rock meshes, verify with exact fast triangle-level camera cone rays
          // so we clip ONLY when an actual rock face truly blocks the view (zero false positives!)
          const probeOffsets: Array<[number, number, number, number, number, number]> = [
            [0, 0, 0, 0, 0, 0],
            [0, -0.25, 0, 0, -0.85, 0],
            [rightX * 1.35, -0.3, rightZ * 1.35, rightX * 0.5, -0.75, rightZ * 0.5],
            [-rightX * 1.35, -0.3, -rightZ * 1.35, -rightX * 0.5, -0.75, -rightZ * 0.5],
          ];
          const maxHitDist = Math.max(3.8, segLen - 0.35);
          const obsRay = this.scratchObsRay;
          for (let r = 0; r < probeOffsets.length; r++) {
            const [ox, oy, oz, gx, gy, gz] = probeOffsets[r];
            const roX = camPos.x + ox;
            const roY = camPos.y + oy;
            const roZ = camPos.z + oz;
            const rdX = goalX + gx - roX;
            const rdY = goalY + gy - roY;
            const rdZ = goalZ + gz - roZ;
            const len = Math.hypot(rdX, rdY, rdZ);
            if (len < 0.2) continue;
            const inv = 1 / len;
            obsRay.origin.set(roX, roY, roZ);
            obsRay.direction.set(rdX * inv, rdY * inv, rdZ * inv);
            obsRay.length = maxHitDist;
            const hit = obsRay.intersectsMesh(p.mesh, false);
            if (hit.hit && hit.distance < maxHitDist) {
              blocked = true;
              break;
            }
          }
        } else {
          blocked = true;
        }
      }

      const targetVis = blocked ? 0.0 : 1.0;
      if (Math.abs(p.mesh.visibility - targetVis) > 0.015) {
        p.mesh.visibility += (targetVis - p.mesh.visibility) * fadeRate;
        anyChanging = true;
      } else {
        p.mesh.visibility = targetVis;
      }
      // Fully clip blocked opaque trees/boulders cleanly out of view, and restore immediately when clear!
      p.mesh.isVisible = p.mesh.visibility > 0.06;
    }
    this.obsFadeSettled = !anyChanging;
  }

  private updateFlightCamera(dt: number): void {
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const ball = this.ballState.pos;

    if (club.category === 'putter') {
      // Silky broadcast putt tracking locked cleanly along the putt heading (ZERO 180° flip & NEVER skims ground when rolling off green!)
      const lockedFwd = this.aimDirXZ.lengthSquared() > 0.01 ? this.aimDirXZ : new Vector3(0, 0, -1);
      const offGreenDrop = Math.max(0, this.currentBallGroundY - ball.y);
      const rolledOffGreen = this.ballState.surface !== 'green' || offGreenDrop > 0.55;
      const backDist = rolledOffGreen ? 8.2 : 5.6;
      const liftH = rolledOffGreen ? 4.8 + Math.min(2.2, offGreenDrop * 0.45) : 3.05;
      const midTarget = Vector3.Lerp(ball, this.pinPos, rolledOffGreen ? 0.14 : 0.28);
      const idealPos = ball.subtract(lockedFwd.scale(backDist)).add(new Vector3(0, liftH, 0));
      this.applyIdealCameraSafety(idealPos, ball, true);
      const idealTarget = new Vector3(midTarget.x, ball.y + 0.15, midTarget.z);
      const posSmooth = 1 - Math.exp(-2.6 * dt);
      const tgtSmooth = 1 - Math.exp(-4.4 * dt);
      Vector3.LerpToRef(this.camPosCurrent, idealPos, posSmooth, this.camPosCurrent);
      this.clampCameraAboveFloor(this.camPosCurrent, true);
      Vector3.LerpToRef(this.camTargetCurrent, idealTarget, tgtSmooth, this.camTargetCurrent);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      this.updateCameraObstacleFade(dt, ball);
      return;
    }

    // Smoothly track flight direction in mid-air, then LOCK the broadcast heading once the ball lands/rolls
    // so backspin zip-back, green break curves, and slowing down NEVER whip or jerk the camera!
    const velHoriz = new Vector3(this.ballState.vel.x, 0, this.ballState.vel.z);
    if (this.flightElapsed < 0.12) {
      this.flightCamDirXZ.copyFrom(this.aimDirXZ);
    } else if (!this.ballState.hasBounced && !this.ballState.rolling && velHoriz.lengthSquared() > 4.0) {
      const targetDir = velHoriz.normalize();
      const dirK = 1 - Math.exp(-2.2 * dt);
      Vector3.LerpToRef(this.flightCamDirXZ, targetDir, dirK, this.flightCamDirXZ);
      if (this.flightCamDirXZ.lengthSquared() > 0.01) this.flightCamDirXZ.normalize();
    }
    const travelDir = this.flightCamDirXZ.lengthSquared() > 0.01 ? this.flightCamDirXZ : this.aimDirXZ;
    const right = Vector3.Cross(Vector3.Up(), travelDir).normalize();

    // Smoothly ramp broadcast "occasion zoom" when a 100m+ approach lands on the green!
    const wantOccasionZoom =
      this.greenOccasionZoomActive && !this.ballState.inWater && !this.ballState.outOfBounds;
    this.greenOccasionZoomBlend = wantOccasionZoom
      ? Math.min(1, this.greenOccasionZoomBlend + dt * 1.35)
      : Math.max(0, this.greenOccasionZoomBlend - dt * 2.5);
    const occ = this.greenOccasionZoomBlend;
    const occEase = occ * occ * (3 - 2 * occ);
    this.camera.fov = this.baseAdaptiveFovRad * (1 - 0.15 * occEase);

    let idealPos: Vector3;
    let idealTarget: Vector3;
    const sightFocus = this.ballState.inWater && this.waterSplashPos ? this.waterSplashPos : ball;

    if (this.ballState.inWater && this.waterSplashPos) {
      // Elevated crystal-clear broadcast vantage locked directly onto the water hazard splash & expanding ripples!
      idealPos = this.waterSplashPos.subtract(travelDir.scale(15.5)).add(right.scale(4.2)).add(new Vector3(0, 8.8, 0));
      idealTarget = this.waterSplashPos.add(new Vector3(0, 0.25, 0));
    } else if (this.flightElapsed < 0.38) {
      idealPos = this.camPosCurrent.clone();
      idealTarget = ball.clone();
    } else if (!this.ballState.hasBounced) {
      // Mid-air sweeping chase cam with spacious view of the valley & landing zone!
      idealPos = ball.subtract(travelDir.scale(11.0)).add(right.scale(3.0)).add(new Vector3(0, 4.6, 0));
      idealTarget = ball.add(travelDir.scale(8)).add(new Vector3(0, -1.2, 0));
    } else {
      // Elevated landing cam — smoothly zooms closer & lower for 100m+ green landings to make it an occasion!
      const backDist = 13.8 - occEase * 6.6; // 13.8m -> 7.2m dramatic close-up!
      const sideOff = 3.8 - occEase * 1.4;   // 3.8m -> 2.4m
      const liftH = 6.8 - occEase * 3.3;     // 6.8m -> 3.5m
      const pinBias = 0.18 + occEase * 0.08;
      idealPos = ball.subtract(travelDir.scale(backDist)).add(right.scale(sideOff)).add(new Vector3(0, liftH, 0));
      idealTarget = Vector3.Lerp(ball, this.pinPos, pinBias).add(new Vector3(0, occEase * 0.16, 0));
    }

    // Enforce safe broadcast distance from ball (tightens smoothly during 100m+ green occasion zoom!)
    const minDist = this.ballState.inWater
      ? 12.5
      : this.ballState.hasBounced
        ? 12.5 - occEase * 6.0
        : 9.5;
    const camToBall = idealPos.subtract(sightFocus);
    if (this.flightElapsed >= 0.38 && camToBall.length() < minDist) {
      const pushDir = camToBall.lengthSquared() > 0.01 ? camToBall.normalize() : travelDir.scale(-1).add(new Vector3(0, 0.48, 0)).normalize();
      idealPos = sightFocus.add(pushDir.scale(minDist));
    }

    // Stage A: smoothly lift ideal destination over terrain, water, rocks, signs & ridges BEFORE lerp (0 wobble!)
    this.applyIdealCameraSafety(idealPos, sightFocus, true);

    if (!this.ballState.inWater && idealTarget.y < Math.min(this.teePos.y, this.pinPos.y) - 6) {
      idealTarget.y = Math.min(this.teePos.y, this.pinPos.y);
    }

    // Frame-rate-independent velvety exponential camera damping (gentler on green roll so animations feel cinematic!)
    const onGreenRoll = this.ballState.hasBounced || this.ballState.rolling;
    const posK = 1 - Math.exp(-(onGreenRoll ? 2.4 : 3.8) * dt);
    const tgtK = 1 - Math.exp(-(onGreenRoll ? 4.8 : 6.5) * dt);
    Vector3.LerpToRef(this.camPosCurrent, idealPos, posK, this.camPosCurrent);
    // Stage B: monotonic vertical floor clamp ONLY (never snaps X/Z -> silky smooth + zero terrain/water clipping!)
    this.clampCameraAboveFloor(this.camPosCurrent, true);
    Vector3.LerpToRef(this.camTargetCurrent, idealTarget, tgtK, this.camTargetCurrent);
    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);
    this.updateCameraObstacleFade(dt, sightFocus);
  }

  // === ULTRA-SMOOTH ZERO-STUTTER IN-PLACE 3D SHOT TRACER TUBE ===
  private tracerPathBuf: Vector3[] = [];
  private tracerRadiiBuf: number[] = [];
  private lastTracerTip = new Vector3(Number.NaN, Number.NaN, Number.NaN);
  private lastTracerPtCount = 0;

  private clearShotTracer(): void {
    this.tracerPoints = [];
    this.lastTracerPtCount = 0;
    this.lastTracerTip.set(Number.NaN, Number.NaN, Number.NaN);
    if (this.tracerMesh) {
      this.tracerMesh.dispose();
      this.tracerMesh = null;
    }
  }

  /**
   * Fluid, Zero-Pulse Broadcast TopTracer Tube:
   * Already-passed trail rings stay 100% locked in 3D world space (never sliding or pushing forward!),
   * while ONLY the leading tip glides seamlessly behind the moving golf ball through flight, bounce & roll!
   */
  private rebuildShotTracerMesh(liveTipPos?: Vector3): void {
    const MAX_RINGS = 240;

    // Skip redundant 2,400-vertex GPU tube rebuilds when ball tip moved < 3.5cm and no new point was added!
    if (
      this.tracerMesh &&
      liveTipPos &&
      this.tracerPoints.length === this.lastTracerPtCount &&
      Number.isFinite(this.lastTracerTip.x) &&
      Vector3.DistanceSquared(this.lastTracerTip, liveTipPos) < 0.0012
    ) {
      return;
    }

    // Trim oldest samples gently only on extraordinarily long multi-bounce shots (> MAX_RINGS - 2)
    while (this.tracerPoints.length > MAX_RINGS - 2) {
      const compacted: Vector3[] = [this.tracerPoints[0]];
      for (let i = 1; i < this.tracerPoints.length - 1; i += 2) {
        compacted.push(this.tracerPoints[i]);
      }
      compacted.push(this.tracerPoints[this.tracerPoints.length - 1]);
      this.tracerPoints = compacted;
    }

    const activePts: Vector3[] = [];
    for (let i = 0; i < this.tracerPoints.length; i++) {
      const pt = this.tracerPoints[i];
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y) || !Number.isFinite(pt.z)) continue;
      const prevPt = activePts[activePts.length - 1];
      if (!prevPt || Vector3.DistanceSquared(prevPt, pt) > 0.0004) {
        activePts.push(pt);
      }
    }
    if (liveTipPos && Number.isFinite(liveTipPos.x) && Number.isFinite(liveTipPos.y) && Number.isFinite(liveTipPos.z)) {
      const last = activePts[activePts.length - 1];
      if (!last || Vector3.DistanceSquared(last, liveTipPos) > 0.0004) {
        activePts.push(liveTipPos.clone());
      }
    }
    const activeCount = activePts.length;
    if (activeCount < 2) return;
    if (Vector3.DistanceSquared(activePts[0], activePts[activeCount - 1]) < 0.005) return;

    this.lastTracerPtCount = this.tracerPoints.length;
    if (liveTipPos) this.lastTracerTip.copyFrom(liveTipPos);

    if (this.tracerPathBuf.length !== MAX_RINGS) {
      this.tracerPathBuf = Array.from({ length: MAX_RINGS }, () => new Vector3());
      this.tracerRadiiBuf = new Array<number>(MAX_RINGS).fill(0.0001);
    }
    const path = this.tracerPathBuf;
    const radii = this.tracerRadiiBuf;

    const tip = activePts[activeCount - 1];
    const prev = activePts[activeCount - 2];
    const dx = tip.x - prev.x;
    const dy = tip.y - prev.y;
    const dz = tip.z - prev.z;
    const tipDirLen = Math.hypot(dx, dy, dz);
    const stepX = tipDirLen > 1e-4 ? (dx / tipDirLen) * 0.0002 : 0;
    const stepY = tipDirLen > 1e-4 ? (dy / tipDirLen) * 0.0002 : 0;
    const stepZ = tipDirLen > 1e-4 ? (dz / tipDirLen) * 0.0002 : -0.0002;

    const fullRadius = BALL_RADIUS_M * 0.8;
    const tailRadius = BALL_RADIUS_M * 0.3;

    let cumDist = 0;
    for (let i = 0; i < activeCount; i++) {
      const pt = activePts[i];
      if (i > 0) cumDist += Vector3.Distance(activePts[i - 1], pt);
      path[i].copyFrom(pt);
      const startRamp = Math.min(1, cumDist / 4.5);
      const isTip = i === activeCount - 1;
      radii[i] = (tailRadius + (fullRadius - tailRadius) * startRamp) * (isTip ? 0.82 : 1.0);
    }
    for (let i = activeCount; i < MAX_RINGS; i++) {
      const k = i - activeCount + 1;
      path[i].set(tip.x + stepX * k, tip.y + stepY * k, tip.z + stepZ * k);
      radii[i] = 0.0001;
    }

    try {
      if (!this.tracerMesh) {
        this.tracerMesh = MeshBuilder.CreateTube(
          'shotTracerTube',
          {
            path,
            tessellation: 8,
            updatable: true,
            radiusFunction: (i) => radii[i] ?? 0.0001,
            cap: Mesh.NO_CAP,
          },
          this.scene,
        );
        this.tracerMesh.material = this.tracerMat;
        this.tracerMesh.isPickable = false;
      } else {
        MeshBuilder.CreateTube('shotTracerTube', {
          path,
          instance: this.tracerMesh,
          radiusFunction: (i) => radii[i] ?? 0.0001,
        });
      }
    } catch {
      // Degenerate path guard: never let shot tracer update crash the render loop
    }
  }

  // === ROCK-SOLID, ZERO-STUCK POINTER AIMING ON CANVAS ===

  private bindInputEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('wheel', this.onCanvasWheel, { passive: false });
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  private onWindowBlur = () => {
    this.windowFocused = false;
    this.unfocusedSinceMs = performance.now();
    this.isDragging = false;
    this.isTouchDrag = false;
    this.activePointerId = null;
    this.pendingAimDeltaDeg = 0;
    this.pendingHeightDeltaDeg = 0;
  };

  private onCanvasWheel = (e: WheelEvent) => {
    // Only allow scroll-wheel backspin during the active 50m in-flight window on >= 100m shots before 1st bounce!
    if (this.phase !== 'flight' || !this.backspinEligible || !this.backspinWindowActive || this.ballState.hasBounced) {
      return;
    }
    if (Math.abs(e.deltaY) < 1) return;
    e.preventDefault();
    // Scroll BACKWARD (deltaY > 0) adds backspin (+10%); scroll FORWARD (deltaY < 0) dials it back (−10%)
    // so the player can fine-tune the optimal amount before it locks when the ball lands!
    const step = e.deltaY > 0 ? 0.1 : -0.1;
    this.adjustBackspin(step);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.windowFocused = true;
    this.unfocusedSinceMs = 0;
    this.forceSingleFrame = true;
    golfAudio.unlockAndPreload();

    // Dev Mode ONLY: when Object Pick Mode is enabled in Dev Zone, clicking any 3D tree/rock/prop selects its material!
    if (e.button === 0 && this.objectPickMode) {
      const rect = this.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const pick = this.scene.pick(
        px,
        py,
        (m) => m !== this.skybox && m.isVisible && m.isEnabled() && m.getTotalVertices() > 0,
      );
      if (pick?.hit && pick.pickedMesh) {
        const matId = this.materialInspector.getIdForMesh(pick.pickedMesh);
        if (matId) {
          this.selectedMaterialId = matId;
          this.materialInspector.setHighlightOutline(matId);
          golfAudio.playUiClick(720);
          this.pushHudSnapshot(true);
          return;
        }
      }
    }

    if (this.phase === 'flyover') {
      this.skipFlyover();
      return;
    }
    if (e.button === 0 && this.isInSetupPhase()) {
      // Allow clicking directly on the gently flashing 3D Draw (left) or Fade (right) curved arrows!
      if (!this.objectPickMode && PGA_TOUR_CLUBS[this.clubIndex].category !== 'putter') {
        const rect = this.canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const curvePick = this.scene.pick(
          px,
          py,
          (m) => (m === this.drawArrowMesh || m === this.fadeArrowMesh) && m.isEnabled() && m.isPickable,
        );
        if (curvePick?.hit && curvePick.pickedMesh) {
          const pickedMode: ShotCurveMode = curvePick.pickedMesh === this.drawArrowMesh ? 'draw' : 'fade';
          if (this.shotCurveSelecting && this.shotCurveMode === pickedMode) {
            this.lockShotCurve();
          } else {
            this.selectShotCurveMode(pickedMode);
          }
          return;
        }
      }
      this.isDragging = true;
      this.isTouchDrag = e.pointerType === 'touch';
      this.activePointerId = e.pointerId;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    // Safety guard: if primary mouse button is no longer held, immediately end drag so it can NEVER get stuck!
    if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
      this.onPointerUp(e);
      return;
    }
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;

    const isTouch = e.pointerType === 'touch';
    const fineMult = e.shiftKey ? 0.35 : 1.0;
    const isPutting = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter' || this.ballState.surface === 'green';

    if (isTouch) {
      // Mobile touchscreen: buttery, 1:1 responsive thumb aiming & loft control with zero sluggishness!
      if (!isPutting && Math.abs(dy) > Math.abs(dx) * 1.55 && Math.abs(dy) > 0.6) {
        const clampedDy = Math.max(-90, Math.min(90, dy));
        const deltaH = -clampedDy * 0.088;
        this.adjustLaunchHeightDeg(deltaH * 0.72, true);
        this.pendingHeightDeltaDeg += deltaH * 0.28;
      } else if (Math.abs(dx) > 0.1) {
        const touchSens = isPutting ? 0.088 : 0.148;
        const clampedDx = Math.max(-100, Math.min(100, dx));
        const deltaDeg = clampedDx * touchSens;
        // Apply 78% instantaneously on touch move + 22% silk micro-glide so screen feels directly glued to finger!
        this.adjustAimDeg(deltaDeg * 0.78, true);
        this.pendingAimDeltaDeg += deltaDeg * 0.22;
      }
      return;
    }

    // Desktop mouse: ultra-refined, silky precision aiming & height control (Shift for micro-fine!)
    if (!isPutting && Math.abs(dy) > Math.abs(dx) * 1.45 && Math.abs(dy) > 0.35) {
      const clampedDy = Math.max(-40, Math.min(40, dy));
      this.pendingHeightDeltaDeg += -clampedDy * 0.036 * fineMult;
    } else if (Math.abs(dx) > 0.05) {
      const baseSens = isPutting ? 0.028 : 0.048;
      const clampedDx = Math.max(-45, Math.min(45, dx));
      this.pendingAimDeltaDeg += clampedDx * baseSens * fineMult;
    }
  };

  private onPointerUp = (_e?: PointerEvent) => {
    this.isDragging = false;
    this.isTouchDrag = false;
    this.activePointerId = null;
    if (this.previewDirty) {
      this.previewDirty = false;
      this.lastPreviewSimMs = performance.now();
      this.alignGolferToBallAndAim(true);
      this.updateShotPreview();
    }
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
    if (this.disposed) return;
    const now = performance.now();
    const highFreq =
      this.phase === 'backswing' ||
      this.phase === 'accuracy' ||
      this.phase === 'flight' ||
      this.shotCurveSelecting;
    // Keep 60Hz (16ms) silky needle updates during active 3-click swing & flight,
    // while keeping idle HUD pushes ultra-light (220ms desktop / 250ms mobile -> ~2.5x less React churn!)
    const minInterval = highFreq ? 16 : this.isMobile ? 250 : 220;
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
      presetLoadingLabel: this.presetLoadingLabel,
      holeLoading: this.holeLoading,
      hole: this.currentHole,
      holeDistanceM: this.holeDistanceM,
      holeDistancesByNumber: { ...this.holeDistancesByNumber },
      strokeNumber: this.strokeNumber,
      distanceToPinM: distToPinM,
      elevationDeltaM: elevDeltaM,
      playsLikeM,
      lie: this.ballState.surface,
      lieLabel: lieProfile.label,
      clubIndex: this.clubIndex,
      club,
      shotShape: this.shotShape,
      swingStyle: this.swingStyle,
      shotCurveMode: this.shotCurveMode,
      shotCurveSelecting: this.shotCurveSelecting,
      shotCurveSweep01: this.shotCurveSweep01,
      shotCurveLockedAmount: this.shotCurveLockedAmount,
      launchHeightDeltaDeg: this.launchHeightDeltaDeg,
      actualLaunchDeg: Math.round(computeActualLaunchDeg(club, this.launchHeightDeltaDeg, this.shotShape)),
      userBackspin01: this.userBackspin01,
      backspinEligible: this.backspinEligible,
      backspinWindowActive: this.backspinWindowActive,
      windSpeedMs: this.windSpeedMs,
      windDirDeg: this.windDirDeg,
      windRelativeDeg,
      meterPower01: this.meterPower01,
      meterLockedPower01: this.meterLockedPower01,
      meterPointerU: this.meterPointerU,
      meterAccuracyPos: this.meterAccuracyPos,
      meterLockedAccuracy: this.meterLockedAccuracy,
      lastShotQuality: this.lastShotQuality,
      lastCarryM: this.ballState.carryM,
      lastTotalM: this.ballState.totalDistM,
      lastApexM: this.ballState.apexM,
      cameraMode: this.cameraMode,
      mapInspectTip: this.mapInspectTip,
      pullbackActive: this.pullbackActive,
      greenGridVisible: this.isPlayerOnGreen() && this.greenGrid.isVisible(),
      ballGridVisible: this.isPlayerOnGreen() && this.ballGridVisible && this.greenGrid.areBeadsVisible(),
      muted: golfAudio.muted,
      // Pass stable immutable references (setters already replace with new objects) to prevent 60Hz React churn!
      lighting: this.lighting,
      cameraSettings: this.cameraSettings,
      postProcess: this.postProcess,
      greenTurf: this.greenTurf,
      teeInnerTurf: this.teeInnerTurf,
      teeOuterTurf: this.teeOuterTurf,
      fringeTurf: this.fringeTurf,
      roughGrass: this.roughGrass,
      bankMaterial: this.bankMaterial,
      bunkerSand: this.bunkerSand,
      bunkerFringe: this.bunkerFringe,
      playerAppearance: this.playerAppearance,
      sceneMaterials: this.materialInspector.getCatalog(),
      selectedMaterialId: this.selectedMaterialId,
      objectPickMode: this.objectPickMode,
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
    if (this.disposed) return;
    this.disposed = true;
    this.hdriLoadToken++;
    if (this.bootTimerId !== null) {
      window.clearTimeout(this.bootTimerId);
      this.bootTimerId = null;
    }
    if (this.hdriTimeoutId !== null) {
      window.clearTimeout(this.hdriTimeoutId);
      this.hdriTimeoutId = null;
    }
    this.hdriAbortController?.abort();
    this.hdriAbortController = null;

    const safe = (fn: () => void) => {
      try {
        fn();
      } catch {
        // Ignore individual teardown errors so WebGL scene & engine ALWAYS release cleanly!
      }
    };

    safe(() => this.engine.stopRenderLoop());
    if (this.contextLostObserver) {
      safe(() => this.engine.onContextLostObservable.remove(this.contextLostObserver));
      this.contextLostObserver = null;
    }
    if (this.contextRestoredObserver) {
      safe(() => this.engine.onContextRestoredObservable.remove(this.contextRestoredObserver));
      this.contextRestoredObserver = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('focus', this.onWindowFocus);
    safe(() => this.gpuLockChannel?.close());
    this.gpuLockChannel = null;
    this.canvas.removeEventListener('webglcontextlost', this.handleCanvasContextLost);
    window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('wheel', this.onCanvasWheel);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('blur', this.onWindowBlur);

    // Clear global debug handle so disposed Scene/Engine/meshes can be garbage collected!
    const winRec = window as unknown as Record<string, { engine?: unknown } | undefined>;
    if (winRec.__wallaceDebug?.engine === this) {
      delete winRec.__wallaceDebug;
    }

    safe(() => golfAudio.suspend());
    safe(() => {
      if (this.scene.environmentTexture === this.hdrTex) {
        this.scene.environmentTexture = null;
      }
    });
    safe(() => this.greenGrid.dispose());
    safe(() => this.turfImpactFx.dispose());
    safe(() => this.flyingGolfTee.dispose());
    safe(() => this.contactShadows.dispose());
    safe(() => this.menuFlybyClouds.dispose());
    safe(() => this.ssaoPipeline?.dispose());
    safe(() => this.pipeline?.dispose());
    safe(() => this.shadowGen?.dispose());
    safe(() => this.hdrTex?.dispose());
    safe(() => this.skyDomeTex?.dispose());
    safe(() => this.skyDomeMat?.dispose());
    safe(() => this.skybox?.dispose());
    safe(() => this.aimPreviewLines?.dispose());
    safe(() => this.directionArrowMat?.dispose());
    safe(() => this.heightArrowMat?.dispose());
    safe(() => this.compassHaloMat?.dispose());
    safe(() => this.tracerMat?.dispose());
    safe(() => this.glowArrowShaderMat?.dispose());
    safe(() => this.softCloudShaderMat?.dispose());
    safe(() => this.drawArrowShaderMat?.dispose());
    safe(() => this.fadeArrowShaderMat?.dispose());
    safe(() => this.compassGlowTex?.dispose());
    safe(() => this.greenTurfRig?.dispose());
    safe(() => this.teeInnerTurfRig?.dispose());
    safe(() => this.teeOuterTurfRig?.dispose());
    safe(() => this.fringeTurfRig?.dispose());
    safe(() => this.roughGrassRig?.dispose());
    safe(() => this.bankMatRig?.dispose());
    safe(() => this.bunkerSandRig?.dispose());
    safe(() => this.bunkerFringeRig?.dispose());
    safe(() => this.playerCustomizer?.dispose());
    for (const rt of this.holeRuntimes.values()) {
      safe(() => rt.animatedFlagstick?.dispose());
      safe(() => rt.hazardStakesAndDropZone?.dispose());
    }
    this.holeRuntimes.clear();
    this.animatedFlagstick = null;
    this.hazardStakesAndDropZone = null;
    safe(() => this.sharedTeeSignMat?.dispose());
    this.sharedTeeSignMat = null;
    safe(() => this.coastalSeaScenery?.dispose());
    safe(() => this.distantBirdFlocks?.dispose());
    safe(() => this.pineForestScatter?.dispose());
    safe(() => this.materialInspector.dispose());
    safe(() => this.stylizedWater?.dispose());
    safe(() => this.lensFlareSystem?.dispose());
    safe(() => this.lensFlareTex?.dispose());
    safe(() => this.lensRingTex?.dispose());
    safe(() => this.lensStreakTex?.dispose());
    safe(() => this.sunCoronaMesh?.dispose());
    safe(() => this.sunCoronaMat?.dispose());
    safe(() => this.pixelArtPostProcess?.dispose(this.camera));
    safe(() => this.clearShotTracer());
    this.pickableSurfaces = [];
    this.treeMeshColliders = [];
    this.occludableProps = [];
    this.cameraSolidBoxes = [];
    this.cloudMeshes = [];
    safe(() => this.scene.dispose());
    safe(() => this.engine.dispose());
  }
}
