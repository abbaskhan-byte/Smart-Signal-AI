import type { ArrivalRates, Direction, ScenarioConfig, ScheduledArrival } from '../types/index';
import { SeededRandom } from './seededRandom';
import { DEFAULT_VEHICLE_LENGTH, EMERGENCY_COLOR, NOMINAL_SPEED, VEHICLE_PALETTE } from './vehicle';

const DIRECTIONS: readonly Direction[] = ['N', 'S', 'E', 'W'];

/**
 * Generates a deterministic vehicle arrival schedule using a Poisson arrival
 * process (exponential inter-arrival times) driven by a Mulberry32 seeded PRNG.
 *
 * Pre-generating the schedule ensures paired experiments (Fixed Timer vs Q-Learning)
 * replay the exact same traffic demand independently, eliminating RNG divergence.
 */
export function generateArrivalSchedule(
  rates: ArrivalRates,
  duration: number,
  seed: number,
  options?: {
    emergencyMode?: boolean;
    emergencyArrivalTime?: number;
    emergencyDirection?: Direction;
  }
): ScheduledArrival[] {
  const rng = new SeededRandom(seed);
  const arrivals: ScheduledArrival[] = [];
  let seq = 1;

  for (const dir of DIRECTIONS) {
    const ratePerMin = Math.max(0, rates[dir]);
    if (ratePerMin <= 0) continue;
    const ratePerSec = ratePerMin / 60;

    let t = 0;
    while (t < duration) {
      // Exponential inter-arrival time: -ln(1 - u) / lambda
      const u = Math.min(0.999999, Math.max(1e-9, rng.next()));
      const interArrival = -Math.log(1 - u) / ratePerSec;
      // Enforce slight minimum spawn headway so spawned vehicles never overlap
      t += Math.max(1.2, interArrival);
      if (t >= duration) break;

      arrivals.push({
        id: `${dir}-${seq++}`,
        arrivalTime: Number(t.toFixed(2)),
        direction: dir,
        color: rng.pick(VEHICLE_PALETTE),
        length: DEFAULT_VEHICLE_LENGTH,
        maxSpeed: NOMINAL_SPEED + rng.range(-1.0, 1.0),
        isEmergency: false,
      });
    }
  }

  // Optional rule-based emergency vehicle injection (Scenario F)
  if (options?.emergencyMode) {
    const emTime = Math.min(
      Math.max(5, options.emergencyArrivalTime ?? Math.floor(duration * 0.25)),
      Math.max(5, duration - 10)
    );
    const emDir: Direction = options.emergencyDirection ?? 'E';
    arrivals.push({
      id: `EMG-${emDir}-1`,
      arrivalTime: emTime,
      direction: emDir,
      color: EMERGENCY_COLOR,
      length: DEFAULT_VEHICLE_LENGTH + 0.8,
      maxSpeed: NOMINAL_SPEED + 2.5,
      isEmergency: true,
    });
  }

  arrivals.sort((a, b) => a.arrivalTime - b.arrivalTime || a.id.localeCompare(b.id));
  return arrivals;
}

export function generateScenarioSchedule(
  scenario: ScenarioConfig,
  seed: number,
  durationOverride?: number
): ScheduledArrival[] {
  return generateArrivalSchedule(
    scenario.rates,
    durationOverride ?? scenario.duration,
    seed,
    {
      emergencyMode: scenario.emergencyMode,
      emergencyArrivalTime: scenario.emergencyArrivalTime,
      emergencyDirection: scenario.emergencyDirection,
    }
  );
}

/** Creates an immutable deep clone of a pre-generated arrival schedule for fair replay. */
export function cloneArrivalSchedule(schedule: readonly ScheduledArrival[]): ScheduledArrival[] {
  return schedule.map((item) => ({ ...item }));
}
