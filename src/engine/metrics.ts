import type { QueueLengths, SimulationMetrics, Vehicle } from '../types/index';

/**
 * Central metric calculator used across Live Simulation, Training Lab,
 * AI vs Fixed Timer comparisons, and Experiment History so every page uses
 * identical mathematical definitions.
 *
 * Definitions (all times in simulated seconds):
 * - Waiting vehicle: active vehicle with speed < threshold behind/at stop line.
 * - Completed vehicle: vehicle that has exited the simulated intersection corridor.
 * - Average waiting time: mean accumulated waiting time of completed vehicles.
 * - Total accumulated waiting time: sum of waiting time across completed + active vehicles.
 * - Throughput: completed vehicles divided by elapsed simulated minutes.
 */
export function calculateImprovementPercent(
  fixedWaitingTime: number,
  aiWaitingTime: number
): number | null {
  if (!Number.isFinite(fixedWaitingTime) || !Number.isFinite(aiWaitingTime)) {
    return null;
  }
  if (fixedWaitingTime <= 0) {
    return null; // Avoid division by zero; comparison is undefined
  }
  return ((fixedWaitingTime - aiWaitingTime) / fixedWaitingTime) * 100;
}

export function calculateMean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Sample standard deviation (returns null when sample size < 2). */
export function calculateStdDev(values: readonly number[]): number | null {
  if (values.length < 2) return null;
  const mean = calculateMean(values);
  const variance =
    values.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export interface MetricAccumulatorState {
  simTime: number;
  vehiclesSpawned: number;
  completedCount: number;
  completedWaitSum: number;
  maxWaitingTime: number;
  queueSum: number;
  queueSamples: number;
  maxQueueLength: number;
  directionalQueueSums: QueueLengths;
  directionalMaxQueues: QueueLengths;
  currentReward: number;
  cumulativeReward: number;
  signalSwitches: number;
}

export function computeSimulationMetrics(
  acc: MetricAccumulatorState,
  activeVehicles: readonly Vehicle[],
  queueLengths: QueueLengths,
  currentWaitingVehicles: number
): SimulationMetrics {
  const activeWaitSum = activeVehicles.reduce((sum, v) => sum + v.waitingTime, 0);
  const activeMaxWait = activeVehicles.reduce((max, v) => Math.max(max, v.waitingTime), 0);
  const avgWaitingTime =
    acc.completedCount > 0 ? acc.completedWaitSum / acc.completedCount : 0;
  const avgQueueLength = acc.queueSamples > 0 ? acc.queueSum / acc.queueSamples : 0;
  const throughputPerMin =
    acc.simTime > 0 ? acc.completedCount / (acc.simTime / 60) : 0;

  const samples = Math.max(1, acc.queueSamples);

  return {
    simTime: acc.simTime,
    vehiclesSpawned: acc.vehiclesSpawned,
    vehiclesPassed: acc.completedCount,
    vehiclesRemaining: activeVehicles.length,
    currentWaitingVehicles,
    queueLengths: { ...queueLengths },
    avgWaitingTime,
    totalAccumulatedWaitTime: acc.completedWaitSum + activeWaitSum,
    maxWaitingTime: Math.max(acc.maxWaitingTime, activeMaxWait),
    avgQueueLength,
    maxQueueLength: acc.maxQueueLength,
    throughputPerMin,
    signalSwitches: acc.signalSwitches,
    currentReward: acc.currentReward,
    cumulativeReward: acc.cumulativeReward,
    directionalMaxQueues: { ...acc.directionalMaxQueues },
    directionalAvgQueues: {
      N: acc.directionalQueueSums.N / samples,
      S: acc.directionalQueueSums.S / samples,
      E: acc.directionalQueueSums.E / samples,
      W: acc.directionalQueueSums.W / samples,
    },
  };
}
