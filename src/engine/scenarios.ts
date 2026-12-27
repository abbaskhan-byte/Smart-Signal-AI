import type { ScenarioConfig, SignalTimingConfig } from '../types/index';
import { DEFAULT_SIGNAL_TIMING } from './signalController';

/**
 * Illustrative traffic scenario presets (vehicles per simulated minute).
 * Clearly labeled as simulation parameters, not measured real-world city data.
 */
export const PRESET_SCENARIOS: readonly ScenarioConfig[] = [
  {
    id: 'normal',
    name: 'Normal City Traffic',
    shortLabel: 'Normal City',
    description:
      'Balanced, moderate arrival rates across all four approaches. Serves as the primary baseline scenario.',
    intensity: 'Moderate',
    rates: { N: 12, S: 12, E: 11, W: 11 },
    duration: 300,
    timing: { ...DEFAULT_SIGNAL_TIMING },
  },
  {
    id: 'morning-rush',
    name: 'Morning Rush Hour',
    shortLabel: 'Morning Rush',
    description:
      'Heavy inbound North–South commuter demand paired with lighter East–West cross traffic.',
    intensity: 'Directional',
    rates: { N: 24, S: 20, E: 6, W: 7 },
    duration: 300,
    timing: { ...DEFAULT_SIGNAL_TIMING },
  },
  {
    id: 'evening-rush',
    name: 'Evening Rush Hour',
    shortLabel: 'Evening Rush',
    description:
      'Shifted return demand concentrating traffic heavily along the East–West outbound corridor.',
    intensity: 'Directional',
    rates: { N: 7, S: 8, E: 23, W: 22 },
    duration: 300,
    timing: { ...DEFAULT_SIGNAL_TIMING },
  },
  {
    id: 'heavy',
    name: 'Heavy Traffic',
    shortLabel: 'Heavy Traffic',
    description:
      'Sustained high arrival volume from all four directions to stress-test queue buildup and throughput.',
    intensity: 'High',
    rates: { N: 20, S: 19, E: 19, W: 20 },
    duration: 300,
    timing: { ...DEFAULT_SIGNAL_TIMING },
  },
  {
    id: 'unbalanced',
    name: 'Unbalanced Traffic',
    shortLabel: 'Unbalanced',
    description:
      'One major arterial (North and East) receives substantially more traffic than opposing approaches.',
    intensity: 'Unbalanced',
    rates: { N: 26, S: 5, E: 22, W: 4 },
    duration: 300,
    timing: { ...DEFAULT_SIGNAL_TIMING },
  },
  {
    id: 'emergency',
    name: 'Emergency Vehicle Priority',
    shortLabel: 'Emergency Priority',
    description:
      'Injects a prioritized emergency vehicle with an optional rule-based clearance override (yellow & all-red safety still enforced).',
    intensity: 'Priority',
    rates: { N: 16, S: 15, E: 10, W: 10 },
    duration: 300,
    timing: { ...DEFAULT_SIGNAL_TIMING },
    emergencyMode: true,
    emergencyArrivalTime: 45,
    emergencyDirection: 'E',
  },
];

export function createDefaultCustomScenario(): ScenarioConfig {
  return {
    id: 'custom',
    name: 'Custom Scenario',
    shortLabel: 'Custom',
    description:
      'User-defined directional arrival rates, simulation duration, and signal timing constraints.',
    intensity: 'Custom',
    rates: { N: 15, S: 15, E: 8, W: 8 },
    duration: 300,
    timing: { ...DEFAULT_SIGNAL_TIMING },
    isCustom: true,
  };
}

export function getScenarioById(
  id: string,
  customScenario?: ScenarioConfig
): ScenarioConfig {
  if (id === 'custom' && customScenario) {
    return customScenario;
  }
  return PRESET_SCENARIOS.find((s) => s.id === id) ?? PRESET_SCENARIOS[0];
}

export function validateSignalTiming(timing: SignalTimingConfig): string[] {
  const errors: string[] = [];
  if (timing.minGreen < 2 || timing.minGreen > 60) {
    errors.push('Minimum green must be between 2 and 60 simulated seconds.');
  }
  if (timing.maxGreen < 5 || timing.maxGreen > 120) {
    errors.push('Maximum green must be between 5 and 120 simulated seconds.');
  }
  if (timing.maxGreen < timing.minGreen) {
    errors.push('Maximum green must be greater than or equal to minimum green.');
  }
  if (timing.fixedGreenDuration < timing.minGreen || timing.fixedGreenDuration > timing.maxGreen) {
    errors.push('Fixed green duration must lie between minimum green and maximum green.');
  }
  if (timing.yellowDuration < 1 || timing.yellowDuration > 10) {
    errors.push('Yellow clearance duration must be between 1 and 10 simulated seconds.');
  }
  if (timing.allRedDuration < 0 || timing.allRedDuration > 5) {
    errors.push('All-red clearance duration must be between 0 and 5 simulated seconds.');
  }
  return errors;
}

export function validateScenarioConfig(scenario: ScenarioConfig): string[] {
  const errors: string[] = [];
  const dirs: Array<'N' | 'S' | 'E' | 'W'> = ['N', 'S', 'E', 'W'];
  for (const d of dirs) {
    const val = scenario.rates[d];
    if (!Number.isFinite(val) || val < 0 || val > 60) {
      errors.push(`${d} arrival rate must be between 0 and 60 vehicles per minute.`);
    }
  }
  if (
    scenario.rates.N + scenario.rates.S + scenario.rates.E + scenario.rates.W === 0
  ) {
    errors.push('At least one direction must have an arrival rate greater than 0.');
  }
  if (!Number.isInteger(scenario.duration) || scenario.duration < 30 || scenario.duration > 1800) {
    errors.push('Simulation duration must be an integer between 30 and 1800 simulated seconds.');
  }
  errors.push(...validateSignalTiming(scenario.timing));
  return errors;
}
