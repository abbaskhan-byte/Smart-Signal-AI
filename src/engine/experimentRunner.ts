import type {
  Hyperparameters,
  ModelStatus,
  PairedComparisonResult,
  PairedEpisodeResult,
  QTableData,
  RewardConfig,
  ScenarioConfig,
  TrainingEpisodeRecord,
} from '../types/index';
import { cloneArrivalSchedule, generateScenarioSchedule } from './arrivalSchedule';
import { FixedTimerController } from './fixedTimerController';
import {
  calculateImprovementPercent,
  calculateMean,
  calculateStdDev,
} from './metrics';
import { QLearningAgent } from './qLearningAgent';
import { DEFAULT_REWARD_CONFIG } from './rewardCalculator';
import { TrafficEnvironment } from './trafficEnvironment';

/**
 * Runs a single training episode on the given Q-Learning agent and updates its Q-Table.
 * Uses the exact episode seed for deterministic reproducibility.
 */
export function runSingleTrainingEpisode(options: {
  agent: QLearningAgent;
  scenario: ScenarioConfig;
  hyperparameters: Hyperparameters;
  episodeNumber: number;
  episodeSeed: number;
  rewardConfig?: RewardConfig;
  priorRewards: readonly number[];
  movingAvgWindow?: number;
}): TrainingEpisodeRecord {
  const {
    agent,
    scenario,
    hyperparameters,
    episodeNumber,
    episodeSeed,
    rewardConfig = DEFAULT_REWARD_CONFIG,
    priorRewards,
    movingAvgWindow = 20,
  } = options;

  agent.frozen = false;
  agent.setSeed(episodeSeed + 10007);
  const expStart = agent.explorationCount;
  const exploStart = agent.exploitationCount;

  const schedule = generateScenarioSchedule(
    scenario,
    episodeSeed,
    hyperparameters.episodeDuration
  );

  const env = new TrafficEnvironment({
    scenario,
    seed: episodeSeed,
    duration: hyperparameters.episodeDuration,
    decisionInterval: hyperparameters.decisionInterval,
    schedule,
    rewardConfig,
    recordEvents: false,
    recordSeries: false,
  });

  // Run full episode decision by decision
  while (!env.isComplete) {
    env.step(hyperparameters.decisionInterval, agent, (outcome) => {
      if (!outcome.wasControllable) return;
      agent.update(
        outcome.previousStateKey,
        outcome.decision.appliedAction,
        outcome.reward,
        outcome.nextStateKey,
        outcome.isTerminal
      );
    });
  }

  const metrics = env.getMetrics();
  const epsilonUsed = agent.epsilon;
  agent.decayEpsilon();

  const windowSlice = [...priorRewards.slice(-(movingAvgWindow - 1)), metrics.cumulativeReward];
  const movingAvgReward = calculateMean(windowSlice);

  return {
    episode: episodeNumber,
    seed: episodeSeed,
    epsilon: epsilonUsed,
    episodeReward: metrics.cumulativeReward,
    movingAvgReward,
    avgWaitingTime: metrics.avgWaitingTime,
    vehiclesPassed: metrics.vehiclesPassed,
    exploredStates: agent.getExploredStateCount(),
    totalVisits: agent.getTotalVisits(),
    explorationCount: agent.explorationCount - expStart,
    exploitationCount: agent.exploitationCount - exploStart,
    signalSwitches: metrics.signalSwitches,
  };
}

/**
 * Runs a fair paired experiment comparing Fixed Timer vs Frozen Q-Learning Agent (ε=0)
 * across one or more seeds.
 *
 * Fairness guarantee:
 * For each seed, ONE arrival schedule is generated upfront and cloned identically for
 * both controllers so random calls can never diverge between runs.
 */
export function runPairedComparison(options: {
  scenario: ScenarioConfig;
  duration: number;
  seeds: readonly number[];
  qTable: QTableData;
  modelSummary: {
    status: ModelStatus;
    name: string;
    episodesCompleted: number;
    exploredStates: number;
    isUntrainedBaseline: boolean;
  };
  rewardConfig?: RewardConfig;
  name?: string;
}): PairedComparisonResult {
  const {
    scenario,
    duration,
    seeds,
    qTable,
    modelSummary,
    rewardConfig = DEFAULT_REWARD_CONFIG,
  } = options;

  const episodes: PairedEpisodeResult[] = [];

  for (const seed of seeds) {
    // 1. Pre-generate ONE immutable arrival schedule for this seed
    const baseSchedule = generateScenarioSchedule(scenario, seed, duration);

    // 2. Fixed Timer run with cloned schedule
    const fixedCtrl = new FixedTimerController(scenario.timing.fixedGreenDuration);
    const fixedEnv = new TrafficEnvironment({
      scenario,
      seed,
      duration,
      decisionInterval: 1,
      schedule: cloneArrivalSchedule(baseSchedule),
      rewardConfig,
      recordEvents: false,
      recordSeries: true,
    });
    while (!fixedEnv.isComplete) {
      fixedEnv.step(1, fixedCtrl);
    }

    // 3. Frozen Q-Learning Agent (ε=0) run with identical cloned schedule
    const aiCtrl = new QLearningAgent({
      qTable,
      epsilon: 0,
      frozen: true,
      seed: seed + 7919,
    });
    const aiEnv = new TrafficEnvironment({
      scenario,
      seed,
      duration,
      decisionInterval: 1,
      schedule: cloneArrivalSchedule(baseSchedule),
      rewardConfig,
      recordEvents: false,
      recordSeries: true,
      modelStatus: modelSummary.status,
    });
    while (!aiEnv.isComplete) {
      aiEnv.step(1, aiCtrl);
    }

    const fixedMetrics = fixedEnv.getMetrics();
    const aiMetrics = aiEnv.getMetrics();
    const improvementPct = calculateImprovementPercent(
      fixedMetrics.avgWaitingTime,
      aiMetrics.avgWaitingTime
    );

    episodes.push({
      seed,
      fixed: fixedMetrics,
      ai: aiMetrics,
      improvementPct,
      fixedSeries: fixedEnv.timeSeries,
      aiSeries: aiEnv.timeSeries,
    });
  }

  const fixedWaits = episodes.map((e) => e.fixed.avgWaitingTime);
  const aiWaits = episodes.map((e) => e.ai.avgWaitingTime);
  const improvements = episodes
    .map((e) => e.improvementPct)
    .filter((v): v is number => v !== null);

  const fixedMeanWait = calculateMean(fixedWaits);
  const aiMeanWait = calculateMean(aiWaits);

  return {
    id: `exp-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    name:
      options.name ??
      `${scenario.shortLabel} — ${seeds.length > 1 ? `${seeds.length}-Seed` : `Seed ${seeds[0]}`}`,
    createdAt: new Date().toISOString(),
    scenario: { ...scenario, timing: { ...scenario.timing }, rates: { ...scenario.rates } },
    duration,
    seeds: [...seeds],
    modelSummary: {
      ...modelSummary,
      epsilonUsed: 0,
    },
    episodes,
    aggregate: {
      fixedMeanWait,
      aiMeanWait,
      fixedStdWait: calculateStdDev(fixedWaits),
      aiStdWait: calculateStdDev(aiWaits),
      meanImprovementPct:
        improvements.length > 0 ? calculateMean(improvements) : null,
      stdImprovementPct:
        improvements.length >= 2 ? calculateStdDev(improvements) : null,
      fixedMeanPassed: calculateMean(episodes.map((e) => e.fixed.vehiclesPassed)),
      aiMeanPassed: calculateMean(episodes.map((e) => e.ai.vehiclesPassed)),
      fixedMeanQueue: calculateMean(episodes.map((e) => e.fixed.avgQueueLength)),
      aiMeanQueue: calculateMean(episodes.map((e) => e.ai.avgQueueLength)),
      fixedMeanSwitches: calculateMean(episodes.map((e) => e.fixed.signalSwitches)),
      aiMeanSwitches: calculateMean(episodes.map((e) => e.ai.signalSwitches)),
      fixedMeanReward: calculateMean(episodes.map((e) => e.fixed.cumulativeReward)),
      aiMeanReward: calculateMean(episodes.map((e) => e.ai.cumulativeReward)),
      fixedMeanThroughput: calculateMean(episodes.map((e) => e.fixed.throughputPerMin)),
      aiMeanThroughput: calculateMean(episodes.map((e) => e.ai.throughputPerMin)),
      fixedTotalWait: calculateMean(episodes.map((e) => e.fixed.totalAccumulatedWaitTime)),
      aiTotalWait: calculateMean(episodes.map((e) => e.ai.totalAccumulatedWaitTime)),
      fixedMeanMaxQueue: calculateMean(episodes.map((e) => e.fixed.maxQueueLength)),
      aiMeanMaxQueue: calculateMean(episodes.map((e) => e.ai.maxQueueLength)),
      fixedMeanMaxWait: calculateMean(episodes.map((e) => e.fixed.maxWaitingTime)),
      aiMeanMaxWait: calculateMean(episodes.map((e) => e.ai.maxWaitingTime)),
      fixedMeanRemaining: calculateMean(episodes.map((e) => e.fixed.vehiclesRemaining)),
      aiMeanRemaining: calculateMean(episodes.map((e) => e.ai.vehiclesRemaining)),
    },
  };
}
