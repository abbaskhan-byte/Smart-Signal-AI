import type { RewardConfig } from '../types/index';

export const DEFAULT_REWARD_CONFIG: RewardConfig = {
  useShaping: false,
  switchPenalty: -0.5,
  throughputBonus: 0.2,
};

/**
 * Core academic reward calculation:
 *   Reward = − (number of waiting vehicles)
 *
 * Values closer to 0 indicate less congestion. Optional shaping terms
 * are disabled by default and only applied if explicitly enabled by the user.
 */
export function calculateReward(
  waitingVehicles: number,
  config: RewardConfig = DEFAULT_REWARD_CONFIG,
  options?: { switched?: boolean; newlyExited?: number }
): number {
  const safeWaiting = Math.max(0, Math.floor(waitingVehicles));
  // Avoid -0 in JavaScript
  let reward = safeWaiting === 0 ? 0 : -safeWaiting;

  if (config.useShaping) {
    if (options?.switched) {
      reward += config.switchPenalty;
    }
    if (options?.newlyExited && options.newlyExited > 0) {
      reward += config.throughputBonus * options.newlyExited;
    }
  }

  return reward;
}
