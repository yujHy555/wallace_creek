export type ClubCategory = 'driver' | 'wood' | 'iron' | 'wedge' | 'putter';
export type ShotShapeMode = 'low' | 'standard' | 'high';

export interface GolfClub {
  id: string;
  shortName: string;
  label: string;
  category: ClubCategory;
  /** PGA Tour Pro average carry distance in metres (sea level, calm wind, flat) */
  carryM: number;
  /** PGA Tour Pro average total distance in metres (fairway release) */
  totalM: number;
  /** Nominal launch angle in degrees */
  launchDeg: number;
  /** Peak ball speed at 100% power (m/s) */
  ballSpeedMs: number;
  /** Backspin at 100% power (RPM) */
  backspinRpm: number;
  /** Static loft in degrees */
  loftDeg: number;
  /** Audio profile */
  audioProfile: 'driver' | 'iron' | 'putter';
}

/**
 * PGA Tour Professional average distances converted accurately to METRES (metric system).
 * Reference baseline: PGA Tour TrackMan averages (Driver ~252m carry / 274m total, 7-Iron ~157m carry, PW ~124m carry).
 */
export const PGA_TOUR_CLUBS: GolfClub[] = [
  { id: '1W', shortName: '1W', label: '1 DRIVER', category: 'driver', carryM: 252, totalM: 274, launchDeg: 10.9, ballSpeedMs: 74.6, backspinRpm: 2680, loftDeg: 9.5, audioProfile: 'driver' },
  { id: '3W', shortName: '3W', label: '3 WOOD', category: 'wood', carryM: 222, totalM: 240, launchDeg: 9.4, ballSpeedMs: 69.8, backspinRpm: 3650, loftDeg: 15.0, audioProfile: 'driver' },
  { id: '5W', shortName: '5W', label: '5 WOOD', category: 'wood', carryM: 210, totalM: 224, launchDeg: 10.2, ballSpeedMs: 66.8, backspinRpm: 4350, loftDeg: 18.0, audioProfile: 'driver' },
  { id: '3I', shortName: '3I', label: '3 IRON', category: 'iron', carryM: 194, totalM: 206, launchDeg: 11.2, ballSpeedMs: 63.1, backspinRpm: 4630, loftDeg: 21.0, audioProfile: 'iron' },
  { id: '4I', shortName: '4I', label: '4 IRON', category: 'iron', carryM: 186, totalM: 197, launchDeg: 11.8, ballSpeedMs: 61.1, backspinRpm: 4840, loftDeg: 24.0, audioProfile: 'iron' },
  { id: '5I', shortName: '5I', label: '5 IRON', category: 'iron', carryM: 177, totalM: 187, launchDeg: 12.8, ballSpeedMs: 59.0, backspinRpm: 5360, loftDeg: 27.0, audioProfile: 'iron' },
  { id: '6I', shortName: '6I', label: '6 IRON', category: 'iron', carryM: 167, totalM: 176, launchDeg: 14.3, ballSpeedMs: 56.6, backspinRpm: 6230, loftDeg: 30.0, audioProfile: 'iron' },
  { id: '7I', shortName: '7I', label: '7 IRON', category: 'iron', carryM: 157, totalM: 165, launchDeg: 16.3, ballSpeedMs: 53.8, backspinRpm: 7100, loftDeg: 34.0, audioProfile: 'iron' },
  { id: '8I', shortName: '8I', label: '8 IRON', category: 'iron', carryM: 146, totalM: 153, launchDeg: 18.1, ballSpeedMs: 51.4, backspinRpm: 8000, loftDeg: 38.0, audioProfile: 'iron' },
  { id: '9I', shortName: '9I', label: '9 IRON', category: 'iron', carryM: 135, totalM: 141, launchDeg: 20.4, ballSpeedMs: 48.7, backspinRpm: 8650, loftDeg: 42.0, audioProfile: 'iron' },
  { id: 'PW', shortName: 'PW', label: 'P WEDGE', category: 'wedge', carryM: 124, totalM: 128, launchDeg: 24.2, ballSpeedMs: 45.6, backspinRpm: 9300, loftDeg: 46.0, audioProfile: 'iron' },
  { id: 'GW', shortName: 'GW', label: 'GAP WEDGE', category: 'wedge', carryM: 110, totalM: 113, launchDeg: 27.5, ballSpeedMs: 42.4, backspinRpm: 9800, loftDeg: 52.0, audioProfile: 'iron' },
  { id: 'SW', shortName: 'SW', label: 'SAND WEDGE', category: 'wedge', carryM: 96, totalM: 98, launchDeg: 31.0, ballSpeedMs: 39.1, backspinRpm: 10300, loftDeg: 56.0, audioProfile: 'iron' },
  { id: 'LW', shortName: 'LW', label: 'LOB WEDGE', category: 'wedge', carryM: 80, totalM: 82, launchDeg: 35.0, ballSpeedMs: 35.5, backspinRpm: 10800, loftDeg: 60.0, audioProfile: 'iron' },
  { id: 'PT', shortName: 'PT', label: 'PUTTER', category: 'putter', carryM: 32, totalM: 32, launchDeg: 0.0, ballSpeedMs: 11.2, backspinRpm: 120, loftDeg: 3.5, audioProfile: 'putter' },
];

export function recommendClubIndex(
  horizontalDistM: number,
  elevationDeltaM: number,
  surface: string,
): number {
  if (surface === 'green' || (surface === 'fringe' && horizontalDistM < 16)) {
    return PGA_TOUR_CLUBS.findIndex((c) => c.id === 'PT');
  }
  if (surface === 'bunker' && horizontalDistM < 75) {
    return PGA_TOUR_CLUBS.findIndex((c) => c.id === 'SW');
  }

  // Elevation plays-like adjustment: every 1m drop plays ~0.9m shorter, uphill plays ~1.05m longer
  const elevAdj = elevationDeltaM < 0 ? elevationDeltaM * 0.9 : elevationDeltaM * 1.05;
  const liePenalty = surface === 'rough' ? 1.18 : surface === 'bunker' ? 1.28 : 1.0;
  const effectiveCarryM = Math.max(12, (horizontalDistM + elevAdj) * liePenalty);

  // Pick shortest club whose PGA carry covers the target cleanly (skip Driver off the deck unless on Tee!)
  let bestIdx = PGA_TOUR_CLUBS.findIndex((c) => c.id === 'LW');
  for (let i = PGA_TOUR_CLUBS.length - 2; i >= 0; i--) {
    const club = PGA_TOUR_CLUBS[i];
    if (club.id === '1W' && surface !== 'tee') continue;
    bestIdx = i;
    if (club.carryM >= effectiveCarryM * 0.97) {
      return i;
    }
  }
  return bestIdx;
}
