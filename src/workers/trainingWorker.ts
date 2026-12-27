/// <reference lib="webworker" />
import { runSingleTrainingEpisode } from '../engine/experimentRunner';
import { QLearningAgent, cloneQTable } from '../engine/qLearningAgent';
import type {
  Hyperparameters,
  QTableData,
  RewardConfig,
  ScenarioConfig,
  TrainingEpisodeRecord,
} from '../types/index';

type StartMessage = {
  type: 'start';
  scenario: ScenarioConfig;
  hyperparameters: Hyperparameters;
  rewardConfig: RewardConfig;
  movingAvgWindow: number;
  initialQTable?: QTableData;
  startEpisode?: number;
};

type ControlMessage = {
  type: 'pause' | 'resume' | 'stop';
};

type WorkerInMessage = StartMessage | ControlMessage;

let paused = false;
let stopped = false;

self.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;

  if (msg.type === 'pause') {
    paused = true;
    return;
  }
  if (msg.type === 'resume') {
    paused = false;
    return;
  }
  if (msg.type === 'stop') {
    stopped = true;
    paused = false;
    return;
  }

  if (msg.type === 'start') {
    paused = false;
    stopped = false;

    const { scenario, hyperparameters, rewardConfig, movingAvgWindow } = msg;
    const agent = new QLearningAgent({
      alpha: hyperparameters.alpha,
      gamma: hyperparameters.gamma,
      epsilon: hyperparameters.initialEpsilon,
      minEpsilon: hyperparameters.minEpsilon,
      epsilonDecay: hyperparameters.epsilonDecay,
      seed: hyperparameters.seed,
      qTable: msg.initialQTable ? cloneQTable(msg.initialQTable) : undefined,
      frozen: false,
    });

    const startEp = msg.startEpisode ?? 1;
    const total = hyperparameters.episodes;
    const priorRewards: number[] = [];
    const recordsBatch: TrainingEpisodeRecord[] = [];
    const batchSize = total <= 30 ? 1 : total <= 150 ? 2 : 5;
    const startWall = Date.now();

    for (let ep = startEp; ep <= total; ep += 1) {
      while (paused && !stopped) {
        await new Promise((r) => setTimeout(r, 60));
      }
      if (stopped) {
        self.postMessage({
          type: 'stopped',
          qTable: cloneQTable(agent.qTable),
          episodesCompleted: ep - 1,
          finalEpsilon: agent.epsilon,
          exploredStates: agent.getExploredStateCount(),
          explorationTotal: agent.explorationCount,
          exploitationTotal: agent.exploitationCount,
          records: recordsBatch,
          elapsedMs: Date.now() - startWall,
        });
        return;
      }

      const episodeSeed = hyperparameters.seed + (ep - 1) * 31;
      const record = runSingleTrainingEpisode({
        agent,
        scenario,
        hyperparameters,
        episodeNumber: ep,
        episodeSeed,
        rewardConfig,
        priorRewards,
        movingAvgWindow,
      });

      priorRewards.push(record.episodeReward);
      recordsBatch.push(record);

      if (recordsBatch.length >= batchSize || ep === total) {
        self.postMessage({
          type: 'progress',
          records: recordsBatch.splice(0, recordsBatch.length),
          currentEpisode: ep,
          totalEpisodes: total,
          epsilon: agent.epsilon,
          exploredStates: agent.getExploredStateCount(),
          explorationTotal: agent.explorationCount,
          exploitationTotal: agent.exploitationCount,
          qTable: cloneQTable(agent.qTable),
          elapsedMs: Date.now() - startWall,
        });
        // Yield briefly to process pause/stop messages cleanly
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    self.postMessage({
      type: 'complete',
      qTable: cloneQTable(agent.qTable),
      episodesCompleted: total,
      finalEpsilon: agent.epsilon,
      exploredStates: agent.getExploredStateCount(),
      explorationTotal: agent.explorationCount,
      exploitationTotal: agent.exploitationCount,
      elapsedMs: Date.now() - startWall,
    });
  }
};
