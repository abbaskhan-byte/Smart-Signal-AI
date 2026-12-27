import type { Direction, Vehicle } from '../types/index';

/**
 * World coordinate constants (in abstract meters, scaled to Canvas pixels by renderer).
 * Every vehicle spawns at position = 0 and travels straight to position = WORLD_LENGTH.
 */
export const WORLD_LENGTH = 260;
export const INTERSECTION_CENTER = 130;
export const INTERSECTION_HALF = 20; // intersection box: [110, 150]
export const STOP_LINE_POS = INTERSECTION_CENTER - INTERSECTION_HALF - 4; // 106
export const CROSSING_END_POS = INTERSECTION_CENTER + INTERSECTION_HALF + 4; // 154

/** Minimum bumper-to-bumper safety gap between stopped vehicles (meters). */
export const MIN_GAP = 3.2;
/** Default vehicle length (meters). */
export const DEFAULT_VEHICLE_LENGTH = 5.4;
/** Speed below which a vehicle approaching/behind the stop line counts as "waiting". */
export const WAITING_SPEED_THRESHOLD = 0.8; // m/s
/** Nominal cruising speed inside the simulated approach (m/s). */
export const NOMINAL_SPEED = 11.5;
/** Acceleration / deceleration rates (m/s^2). */
export const ACCEL_RATE = 4.2;
export const DECEL_RATE = 8.5;

export const VEHICLE_PALETTE = [
  '#38BDF8', // sky
  '#2DD4BF', // teal
  '#94A3B8', // slate
  '#60A5FA', // blue
  '#A78BFA', // soft purple
  '#FBBF24', // amber
  '#E2E8F0', // frost
] as const;

export const EMERGENCY_COLOR = '#EF4444';

export function isDirectionInPhase(direction: Direction, phase: 'NS' | 'EW'): boolean {
  if (phase === 'NS') {
    return direction === 'N' || direction === 'S';
  }
  return direction === 'E' || direction === 'W';
}

export function isVehicleQueued(vehicle: Vehicle): boolean {
  return (
    vehicle.status === 'waiting' &&
    vehicle.position <= STOP_LINE_POS + 1.5
  );
}
