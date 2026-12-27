import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneArrivalSchedule,
  generateScenarioSchedule,
} from './arrivalSchedule';
import { runPairedComparison, runSingleTrainingEpisode } from './experimentRunner';
import { FixedTimerController } from './fixedTimerController';
import {
  calculateImprovementPercent,
  calculateMean,
  calculateStdDev,
} from './metrics';
import {
  DEFAULT_HYPERPARAMETERS,
  QLearningAgent,
  createEmptyQTable,
  validateHyperparameters,
  validateImportedQTable,
} from './qLearningAgent';
import { DEFAULT_REWARD_CONFIG, calculateReward } from './rewardCalculator';
import {
  PRESET_SCENARIOS,
  getScenarioById,
  validateScenarioConfig,
} from './scenarios';
import { SeededRandom } from './seededRandom';
import {
  DEFAULT_SIGNAL_TIMING,
  SafeSignalController,
  hasConflictingGreen,
} from './signalController';
import {
  TOTAL_DISCRETE_STATES,
  categorizeQueue,
  decodeState,
  encodeState,
  getAllStateKeys,
} from './stateEncoder';
import { TrafficEnvironment } from './trafficEnvironment';

test('1-3. Queue categorization boundaries (LOW 0-2, MEDIUM 3-6, HIGH 7+)', () => {
  assert.equal(categorizeQueue(0), 'LOW');
  assert.equal(categorizeQueue(2), 'LOW');
  assert.equal(categorizeQueue(3), 'MEDIUM');
  assert.equal(categorizeQueue(6), 'MEDIUM');
  assert.equal(categorizeQueue(7), 'HIGH');
  assert.equal(categorizeQueue(20), 'HIGH');
});

test('4. Deterministic state encoding, decoding, and 162-state count', () => {
  const key = encodeState({ N: 1, S: 4, E: 8, W: 2 }, 'NS');
  assert.equal(key, 'N:LOW|S:MEDIUM|E:HIGH|W:LOW|P:NS');
  const decoded = decodeState(key);
  assert.deepEqual(decoded, { N: 'LOW', S: 'MEDIUM', E: 'HIGH', W: 'LOW', P: 'NS' });
  const all = getAllStateKeys();
  assert.equal(all.length, TOTAL_DISCRETE_STATES);
  assert.equal(all.length, 162);
  assert.equal(new Set(all).size, 162);
});

test('5. Q-Table initializes all 162 states to zero', () => {
  const table = createEmptyQTable();
  const keys = Object.keys(table);
  assert.equal(keys.length, 162);
  for (const k of keys) {
    assert.equal(table[k].KEEP, 0);
    assert.equal(table[k].SWITCH, 0);
    assert.equal(table[k].visits, 0);
  }
});

test('6. Exact Q-Learning Bellman update formula matches worked academic example', () => {
  const agent = new QLearningAgent({ alpha: 0.1, gamma: 0.95, frozen: false });
  const s = 'N:LOW|S:LOW|E:HIGH|W:LOW|P:NS';
  const sNext = 'N:LOW|S:LOW|E:MEDIUM|W:LOW|P:EW';
  agent.qTable[s].KEEP = -5;
  agent.qTable[sNext].KEEP = -4;
  agent.qTable[sNext].SWITCH = -6;

  // -5 + 0.1 * [-3 + (0.95 * -4) - (-5)] = -5.18
  const updated = agent.update(s, 'KEEP', -3, sNext, false);
  assert.ok(Math.abs(updated - -5.18) < 1e-9, `Expected -5.18, got ${updated}`);
  assert.equal(agent.qTable[s].visits, 1);
  assert.equal(agent.qTable[s].keepVisits, 1);
});

test('7. Epsilon-greedy exploitation chooses highest Q-value when epsilon=0', () => {
  const agent = new QLearningAgent({ epsilon: 0, frozen: true, seed: 123 });
  const s = 'N:LOW|S:LOW|E:HIGH|W:LOW|P:NS';
  agent.qTable[s].KEEP = -10;
  agent.qTable[s].SWITCH = -2;
  const pick = agent.selectAction(s);
  assert.equal(pick.action, 'SWITCH');
  assert.equal(pick.usedExploration, false);
});

test('8. Seeded random PRNG is reproducible', () => {
  const a = new SeededRandom(42);
  const b = new SeededRandom(42);
  const seqA = Array.from({ length: 10 }, () => a.next());
  const seqB = Array.from({ length: 10 }, () => b.next());
  assert.deepEqual(seqA, seqB);
});

test('9. Core reward equals negative waiting vehicles', () => {
  assert.equal(calculateReward(0, DEFAULT_REWARD_CONFIG), 0);
  assert.equal(calculateReward(3, DEFAULT_REWARD_CONFIG), -3);
  assert.equal(calculateReward(12, DEFAULT_REWARD_CONFIG), -12);
});

test('10. Terminal Q-update does not bootstrap from next state', () => {
  const agent = new QLearningAgent({ alpha: 0.2, gamma: 0.95, frozen: false });
  const s = 'N:LOW|S:LOW|E:LOW|W:LOW|P:NS';
  const sNext = 'N:HIGH|S:HIGH|E:HIGH|W:HIGH|P:EW';
  agent.qTable[s].SWITCH = -2;
  agent.qTable[sNext].KEEP = -100; // must be ignored on terminal transition

  // -2 + 0.2 * (-5 - (-2)) = -2.6
  const updated = agent.update(s, 'SWITCH', -5, sNext, true);
  assert.ok(Math.abs(updated - -2.6) < 1e-9, `Expected -2.6, got ${updated}`);
});

test('11-15. Signal controller enforces min green, max green, yellow, all-red, and no conflicting greens', () => {
  const ctrl = new SafeSignalController({
    ...DEFAULT_SIGNAL_TIMING,
    minGreen: 5,
    maxGreen: 30,
    yellowDuration: 3,
    allRedDuration: 1,
  });

  // Min green enforcement
  ctrl.advance(2);
  const tooEarly = ctrl.applyAction('SWITCH');
  assert.equal(tooEarly.overrideApplied, true);
  assert.equal(ctrl.state, 'NS_GREEN');
  assert.equal(hasConflictingGreen(ctrl.state), false);

  // Valid switch after min green -> yellow -> all-red -> EW green
  ctrl.advance(3); // total 5s
  const validSwitch = ctrl.applyAction('SWITCH');
  assert.equal(validSwitch.overrideApplied, false);
  assert.equal(ctrl.state, 'NS_YELLOW');
  assert.equal(hasConflictingGreen(ctrl.state), false);

  ctrl.advance(3);
  assert.equal(ctrl.state, 'ALL_RED_TO_EW');
  ctrl.advance(1);
  assert.equal(ctrl.state, 'EW_GREEN');
  assert.equal(ctrl.switchCount, 1);

  // Max green enforcement
  ctrl.advance(30);
  const forced = ctrl.applyAction('KEEP');
  assert.equal(forced.overrideApplied, true);
  assert.equal(ctrl.state, 'EW_YELLOW');
});

test('16. Fixed timer cycles NS -> yellow -> all-red -> EW', () => {
  const scenario = getScenarioById('normal');
  const env = new TrafficEnvironment({
    scenario,
    seed: 10,
    duration: 45,
    decisionInterval: 1,
  });
  const fixed = new FixedTimerController(scenario.timing.fixedGreenDuration);
  const seenStates = new Set<string>();
  while (!env.isComplete) {
    env.step(1, fixed);
    seenStates.add(env.signal.state);
  }
  assert.ok(seenStates.has('NS_GREEN'));
  assert.ok(seenStates.has('NS_YELLOW'));
  assert.ok(seenStates.has('ALL_RED_TO_EW'));
  assert.ok(seenStates.has('EW_GREEN'));
});

test('17-18. Paired comparison uses identical arrival schedules and independent state', () => {
  const scenario = PRESET_SCENARIOS[4]; // unbalanced
  const baseSchedule = generateScenarioSchedule(scenario, 77, 120);
  const cloneA = cloneArrivalSchedule(baseSchedule);
  const cloneB = cloneArrivalSchedule(baseSchedule);
  assert.deepEqual(cloneA, cloneB);

  cloneA[0].direction = 'W';
  assert.notEqual(cloneA[0].direction, cloneB[0].direction);

  const normalScenario = PRESET_SCENARIOS[0];
  const table = createEmptyQTable();
  const res = runPairedComparison({
    scenario: normalScenario,
    duration: 120,
    seeds: [77, 94],
    qTable: table,
    modelSummary: {
      status: 'untrained',
      name: 'Test Untrained',
      episodesCompleted: 0,
      exploredStates: 0,
      isUntrainedBaseline: true,
    },
  });
  assert.equal(res.episodes.length, 2);
  assert.equal(res.episodes[0].fixed.vehiclesSpawned, res.episodes[0].ai.vehiclesSpawned);
  assert.ok(res.aggregate.fixedMeanWait >= 0);
  assert.ok(res.aggregate.aiMeanWait >= 0);
});

test('19-20. Improvement percentage formula & division-by-zero handling', () => {
  assert.equal(calculateImprovementPercent(20, 15), 25);
  assert.equal(calculateImprovementPercent(10, 12), -20);
  assert.equal(calculateImprovementPercent(0, 5), null);
  assert.equal(calculateMean([10, 20, 30]), 20);
  assert.equal(calculateStdDev([10]), null);
  assert.ok((calculateStdDev([10, 20, 30]) ?? 0) > 9.9);
});

test('21. Integration: short training episode updates Q-Table and accumulates metrics', () => {
  const scenario = getScenarioById('unbalanced');
  const hp = { ...DEFAULT_HYPERPARAMETERS, episodes: 3, episodeDuration: 60 };
  const agent = new QLearningAgent({
    alpha: hp.alpha,
    gamma: hp.gamma,
    epsilon: 0.8,
    minEpsilon: hp.minEpsilon,
    epsilonDecay: hp.epsilonDecay,
    seed: hp.seed,
    frozen: false,
  });

  const ep1 = runSingleTrainingEpisode({
    agent,
    scenario,
    hyperparameters: hp,
    episodeNumber: 1,
    episodeSeed: 42,
    priorRewards: [],
  });
  assert.ok(ep1.exploredStates > 0);
  assert.ok(ep1.episodeReward <= 0);
  assert.ok(agent.getTotalVisits() > 0);
  assert.ok(agent.epsilon < 0.8);
});

test('22. Validation: hyperparameters, scenarios, and imported Q-Table JSON', () => {
  assert.equal(validateHyperparameters(DEFAULT_HYPERPARAMETERS).length, 0);
  assert.ok(validateHyperparameters({ ...DEFAULT_HYPERPARAMETERS, alpha: 0 }).length > 0);

  const valid = getScenarioById('normal');
  assert.equal(validateScenarioConfig(valid).length, 0);
  assert.ok(
    validateScenarioConfig({
      ...valid,
      timing: { ...valid.timing, minGreen: 25, maxGreen: 10 },
    }).length > 0
  );

  const goodTable = createEmptyQTable();
  const ok = validateImportedQTable({ qTable: goodTable });
  assert.equal(ok.valid, true);
  assert.equal(validateImportedQTable({ invalid: true }).valid, false);
});

test('23. Delayed MDP transition causality & action-masking (no corrupted Q(s,SWITCH) during minGreen/clearance)', () => {
  const scenario = getScenarioById('unbalanced');
  const env = new TrafficEnvironment({
    scenario,
    seed: 123,
    duration: 20,
    decisionInterval: 1,
    modelStatus: 'untrained',
  });
  const agent = new QLearningAgent({
    alpha: 0.1,
    gamma: 0.95,
    epsilon: 0,
    frozen: false,
    seed: 99,
  });

  const outcomes: Array<{
    t: number;
    wasControllable: boolean;
    appliedAction: string;
    isTerminal: boolean;
  }> = [];

  while (!env.isComplete) {
    env.step(1, agent, (outcome) => {
      outcomes.push({
        t: env.simTime,
        wasControllable: outcome.wasControllable,
        appliedAction: outcome.decision.appliedAction,
        isTerminal: outcome.isTerminal,
      });
      if (outcome.wasControllable) {
        agent.update(
          outcome.previousStateKey,
          outcome.decision.appliedAction,
          outcome.reward,
          outcome.nextStateKey,
          outcome.isTerminal
        );
      }
    });
  }

  // First emitted transition occurs at t=2 (evaluating the action chosen at t=1 after 1s of physics)
  assert.equal(outcomes.length, 19);
  assert.ok(Math.abs(outcomes[0].t - 2) < 1e-6, `Expected ~2s, got ${outcomes[0].t}`);
  assert.equal(outcomes[0].wasControllable, false); // t=1 is inside minGreen (5s)
  assert.equal(outcomes[outcomes.length - 1].isTerminal, true);

  // During minGreen (t=1..4 -> emitted at t=2..5), controller must not have explored/exploited
  for (let i = 0; i < 4; i += 1) {
    assert.equal(outcomes[i].wasControllable, false);
  }
  // At least one controllable green transition should have updated Q-Table
  assert.ok(agent.getTotalVisits() > 0);
  // Model status must reflect what was configured, never hardcoded 'trained'
  assert.equal(env.lastSnapshot?.modelStatus, 'untrained');
});

test('24. resetStatistics clears active vehicle wait time and resets elapsed throughput clock', () => {
  const scenario = getScenarioById('heavy');
  const env = new TrafficEnvironment({
    scenario,
    seed: 42,
    duration: 180,
    decisionInterval: 1,
  });
  const fixed = new FixedTimerController(scenario.timing.fixedGreenDuration);

  env.step(40, fixed);
  const beforeReset = env.getMetrics();
  assert.ok(beforeReset.simTime >= 39.9);
  assert.ok(env.vehicles.length > 0);

  env.resetStatistics();
  const immediatelyAfter = env.getMetrics();
  assert.equal(immediatelyAfter.simTime, 0);
  assert.equal(immediatelyAfter.avgWaitingTime, 0);
  assert.equal(immediatelyAfter.totalAccumulatedWaitTime, 0);
  assert.equal(immediatelyAfter.maxWaitingTime, 0);
  assert.equal(immediatelyAfter.vehiclesPassed, 0);
  assert.equal(immediatelyAfter.throughputPerMin, 0);
  assert.equal(immediatelyAfter.signalSwitches, 0);
  for (const v of env.vehicles) {
    assert.equal(v.waitingTime, 0);
  }

  env.step(10, fixed);
  const afterTen = env.getMetrics();
  assert.ok(Math.abs(afterTen.simTime - 10) < 0.2, `Expected ~10s elapsed since reset, got ${afterTen.simTime}`);
});

test('25. Zero conflicting greens across multi-seed emergency and heavy scenarios', () => {
  for (const scenarioId of ['normal', 'heavy', 'emergency'] as const) {
    const scenario = getScenarioById(scenarioId);
    for (const seed of [0, 7, 42]) {
      const env = new TrafficEnvironment({
        scenario,
        seed,
        duration: 150,
        decisionInterval: 1,
      });
      const agent = new QLearningAgent({ epsilon: 0.9, frozen: false, seed: seed + 13 });
      while (!env.isComplete) {
        env.step(1, agent);
        assert.equal(
          hasConflictingGreen(env.signal.state),
          false,
          `Conflicting green detected in ${scenarioId} seed=${seed}`
        );
      }
    }
  }
});

test('26. Vehicle non-overlap and minimum gap spacing invariant in heavy traffic', () => {
  const scenario = getScenarioById('heavy');
  const env = new TrafficEnvironment({
    scenario,
    seed: 19,
    duration: 150,
    decisionInterval: 1,
  });
  const fixed = new FixedTimerController(scenario.timing.fixedGreenDuration);
  const MIN_GAP_TOLERANCE = 2.0 - 1e-3; // matches MIN_GAP = 2.0 in vehicle.ts

  while (!env.isComplete) {
    env.step(1, fixed);
    for (const dir of ['N', 'S', 'E', 'W'] as const) {
      const lane = env.vehicles
        .filter((v) => v.direction === dir)
        .sort((a, b) => b.position - a.position);
      for (let i = 1; i < lane.length; i += 1) {
        const lead = lane[i - 1];
        const follower = lane[i];
        const gap = lead.position - lead.length - follower.position;
        assert.ok(
          gap >= MIN_GAP_TOLERANCE,
          `Vehicle overlap/gap violation in lane ${dir} at t=${env.simTime}: gap=${gap.toFixed(3)}`
        );
      }
    }
  }
});

test('27. validateImportedQTable rejects arrays and malformed entries', () => {
  assert.equal(validateImportedQTable({ qTable: [] }).valid, false);
  assert.equal(validateImportedQTable({ qTable: { bad: { KEEP: 'x' } } }).valid, false);
  assert.equal(validateImportedQTable(null).valid, false);
});

