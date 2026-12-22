export type SurfaceType =
  | 'tee'
  | 'fairway'
  | 'fringe'
  | 'green'
  | 'bunker'
  | 'rough'
  | 'banks'
  | 'water'
  | 'bridge'
  | 'rock'
  | 'outOfBounds';

export interface SurfacePhysicsProfile {
  label: string;
  colorHex: string;
  /** Vertical bounce restitution (0..1) */
  restitution: number;
  /** Horizontal tangential velocity retention on bounce (0..1) */
  tangentRetention: number;
  /** Rolling friction coefficient (higher stops faster; green Stimp 10.5 ≈ 0.048) */
  rollingFriction: number;
  /** Spin-to-check bite factor on first bounce (green high, bunker low) */
  spinBite: number;
  /** Lie power multiplier when hitting FROM this surface */
  liePowerMult: number;
  /** Lie spin multiplier when hitting FROM this surface */
  lieSpinMult: number;
}

export const SURFACE_PHYSICS: Record<SurfaceType, SurfacePhysicsProfile> = {
  tee: {
    label: 'TEE BOX',
    colorHex: '#6bd12e',
    restitution: 0.46,
    tangentRetention: 0.74,
    rollingFriction: 0.14,
    spinBite: 0.42,
    liePowerMult: 1.0,
    lieSpinMult: 1.0,
  },
  fairway: {
    label: 'FAIRWAY',
    colorHex: '#7ad932',
    restitution: 0.48,
    tangentRetention: 0.76,
    rollingFriction: 0.135,
    spinBite: 0.55,
    liePowerMult: 0.99,
    lieSpinMult: 0.97,
  },
  fringe: {
    label: 'FRINGE',
    colorHex: '#63c732',
    restitution: 0.28,
    tangentRetention: 0.68,
    rollingFriction: 0.092, // Slightly slower collar roll than the green!
    spinBite: 0.82,
    liePowerMult: 0.96,
    lieSpinMult: 0.92,
  },
  green: {
    label: 'GREEN',
    colorHex: '#4be05c',
    restitution: 0.18, // Receptive championship green — crisp soft hop that sticks approaches!
    tangentRetention: 0.56, // Absorbs approach energy cleanly with slight controlled forward release
    rollingFriction: 0.048, // Calm, approachable Championship green speed (Stimp ~9.8) for smoother, easier putting!
    spinBite: 1.15, // Authentic tour turf-groove check; scroll-wheel backspin zips back strongly!
    liePowerMult: 1.0,
    lieSpinMult: 1.0,
  },
  bunker: {
    label: 'BUNKER',
    colorHex: '#e8c97b',
    restitution: 0.1, // Soft sand thud with slight realistic hop
    tangentRetention: 0.4, // Retains modest forward skid/roll into sand
    rollingFriction: 0.56, // Natural short sand roll-out down bunker slopes
    spinBite: 0.14,
    liePowerMult: 0.64,
    lieSpinMult: 0.72,
  },
  rough: {
    label: 'ROUGH',
    colorHex: '#4f8c26',
    restitution: 0.22,
    tangentRetention: 0.58,
    rollingFriction: 0.2, // Realistic roll on slopes — balls landing on the sloped rough hill around the green roll naturally toward the creek!
    spinBite: 0.22,
    liePowerMult: 0.79,
    lieSpinMult: 0.6,
  },
  banks: {
    label: 'CREEK BANK',
    colorHex: '#d8884e',
    restitution: 0.24,
    tangentRetention: 0.62,
    rollingFriction: 0.14, // Sloped river banks funnel balls cleanly down into the creek water!
    spinBite: 0.2,
    liePowerMult: 0.74,
    lieSpinMult: 0.55,
  },
  bridge: {
    label: 'TIMBER BRIDGE',
    colorHex: '#9c6e42',
    restitution: 0.78, // Lively hard timber plank bounce — ball skips far off the wooden bridge!
    tangentRetention: 0.92,
    rollingFriction: 0.06,
    spinBite: 0.08,
    liePowerMult: 0.92,
    lieSpinMult: 0.85,
  },
  rock: {
    label: 'GRANITE ROCK',
    colorHex: '#8a95a5',
    restitution: 0.86, // Super bouncy real-life stone ricochet!
    tangentRetention: 0.9,
    rollingFriction: 0.06,
    spinBite: 0.05,
    liePowerMult: 0.82,
    lieSpinMult: 0.6,
  },
  water: {
    label: 'WATER HAZARD',
    colorHex: '#2ca6e8',
    restitution: 0.0,
    tangentRetention: 0.0,
    rollingFriction: 1.0,
    spinBite: 0.0,
    liePowerMult: 1.0,
    lieSpinMult: 1.0,
  },
  outOfBounds: {
    label: 'OUT OF BOUNDS',
    colorHex: '#d94c4c',
    restitution: 0.25,
    tangentRetention: 0.5,
    rollingFriction: 0.45,
    spinBite: 0.2,
    liePowerMult: 0.8,
    lieSpinMult: 0.6,
  },
};

export function classifyMaterialToSurface(matNameRaw: string, meshNameRaw: string): SurfaceType {
  const m = (matNameRaw || '').toLowerCase();
  const n = (meshNameRaw || '').toLowerCase();
  if (m.includes('water') || n.includes('water') || n.includes('river') || n.includes('creek')) return 'water';
  if (m.includes('bunker_fringe') || m.includes('rough')) return 'rough';
  if (m.includes('sand') || m.includes('bunker')) return 'bunker';
  if (m.includes('fringe')) return 'fringe';
  if (m.includes('green') && !n.includes('tree')) return 'green';
  if (m.includes('tee_box')) return 'tee';
  if (m.includes('fairway')) return 'fairway';
  if (m.includes('bank')) return 'banks';
  if (m.includes('bridge') || n.includes('bridge')) return 'bridge';
  return 'rough';
}

export interface HoleDefinition {
  number: number;
  name: string;
  par: 3 | 4 | 5;
  /** Nominal metric distance (auto-overridden by exact GLB tee→pin measurement!) */
  distanceM: number;
  glbUrl: string | null;
  mobileGlbUrl?: string | null;
  ready: boolean;
  defaultWindSpeedMs: number;
  defaultWindDirDeg: number;
  description: string;
}

export const WALLACE_CREEK_COURSE: HoleDefinition[] = [
  {
    number: 1,
    name: 'Alpine Drop',
    par: 3,
    distanceM: 128,
    glbUrl: '/assets/models/wallace_hole_01_01.glb',
    mobileGlbUrl: '/assets/models/wallace_hole_01_mobile.glb',
    ready: true,
    defaultWindSpeedMs: 3.2,
    defaultWindDirDeg: 135,
    description: 'Signature downhill Par 3 over the alpine creek and guarding front bunker to an undulating green.',
  },
  {
    number: 2,
    name: 'Pine Ridge',
    par: 4,
    distanceM: 312,
    glbUrl: '/assets/models/wallace_hole_02_01.glb',
    mobileGlbUrl: '/assets/models/wallace_hole_02_01.glb',
    ready: true,
    defaultWindSpeedMs: 3.4,
    defaultWindDirDeg: 110,
    description: 'Elevated island Par 4 across the mid-bay rough and guarding bunker to a sculpted coastal putting green.',
  },
  { number: 3, name: 'Timber Crossing', par: 5, distanceM: 492, glbUrl: null, ready: false, defaultWindSpeedMs: 4.1, defaultWindDirDeg: 95, description: 'Coming soon — creek-lined Par 5.' },
  { number: 4, name: 'Granite Shelf', par: 4, distanceM: 348, glbUrl: null, ready: false, defaultWindSpeedMs: 3.0, defaultWindDirDeg: 160, description: 'Coming soon.' },
  { number: 5, name: 'Canyon Reach', par: 3, distanceM: 162, glbUrl: null, ready: false, defaultWindSpeedMs: 4.5, defaultWindDirDeg: 210, description: 'Coming soon.' },
  { number: 6, name: 'Meadow Sweep', par: 4, distanceM: 384, glbUrl: null, ready: false, defaultWindSpeedMs: 3.4, defaultWindDirDeg: 140, description: 'Coming soon.' },
  { number: 7, name: 'Wallace Bend', par: 4, distanceM: 356, glbUrl: null, ready: false, defaultWindSpeedMs: 3.6, defaultWindDirDeg: 125, description: 'Coming soon.' },
  { number: 8, name: 'Glacier View', par: 5, distanceM: 515, glbUrl: null, ready: false, defaultWindSpeedMs: 4.0, defaultWindDirDeg: 180, description: 'Coming soon.' },
  { number: 9, name: 'Lodge Turn', par: 4, distanceM: 372, glbUrl: null, ready: false, defaultWindSpeedMs: 2.9, defaultWindDirDeg: 85, description: 'Coming soon.' },
  { number: 10, name: 'Cedar Alley', par: 4, distanceM: 360, glbUrl: null, ready: false, defaultWindSpeedMs: 3.2, defaultWindDirDeg: 105, description: 'Coming soon.' },
  { number: 11, name: 'Summit Leap', par: 3, distanceM: 148, glbUrl: null, ready: false, defaultWindSpeedMs: 4.4, defaultWindDirDeg: 225, description: 'Coming soon.' },
  { number: 12, name: 'Silver Creek', par: 5, distanceM: 504, glbUrl: null, ready: false, defaultWindSpeedMs: 3.7, defaultWindDirDeg: 155, description: 'Coming soon.' },
  { number: 13, name: 'Boulder Pass', par: 4, distanceM: 390, glbUrl: null, ready: false, defaultWindSpeedMs: 3.9, defaultWindDirDeg: 170, description: 'Coming soon.' },
  { number: 14, name: 'Blossom Hollow', par: 4, distanceM: 342, glbUrl: null, ready: false, defaultWindSpeedMs: 2.8, defaultWindDirDeg: 90, description: 'Coming soon.' },
  { number: 15, name: 'Eagle Overlook', par: 3, distanceM: 174, glbUrl: null, ready: false, defaultWindSpeedMs: 4.8, defaultWindDirDeg: 200, description: 'Coming soon.' },
  { number: 16, name: 'Valley Run', par: 4, distanceM: 398, glbUrl: null, ready: false, defaultWindSpeedMs: 3.5, defaultWindDirDeg: 130, description: 'Coming soon.' },
  { number: 17, name: 'Waterfall Approach', par: 5, distanceM: 522, glbUrl: null, ready: false, defaultWindSpeedMs: 4.2, defaultWindDirDeg: 145, description: 'Coming soon.' },
  { number: 18, name: 'Wallace Creek Finale', par: 4, distanceM: 405, glbUrl: null, ready: false, defaultWindSpeedMs: 3.6, defaultWindDirDeg: 120, description: 'Coming soon.' },
];
