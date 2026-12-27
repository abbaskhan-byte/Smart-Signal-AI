export type Direction = 'N' | 'S' | 'E' | 'W';
export type Phase = 'NS' | 'EW';
export type SignalState =
  | 'NS_GREEN'
  | 'NS_YELLOW'
  | 'ALL_RED_TO_EW'
  | 'EW_GREEN'
  | 'EW_YELLOW'
  | 'ALL_RED_TO_NS';

export type QueueCategory = 'LOW' | 'MEDIUM' | 'HIGH';
export type Action = 'KEEP' | 'SWITCH';
export type ControllerMode = 'fixed' | 'qlearning';
export type VehicleStatus = 'approaching' | 'waiting' | 'crossing' | 'exited';

export type PageId =
  | 'overview'
  | 'simulation'
  | 'training'
  | 'comparison'
  | 'scenarios'
  | 'analyst'
  | 'history'
  | 'how-it-works'
  | 'settings';

export interface SignalTimingConfig {
  minGreen: number;       // simulated seconds (default 5)
  maxGreen: number;       // simulated seconds (default 30)
  yellowDuration: number; // simulated seconds (default 3)
  allRedDuration: number; // simulated seconds (default 1)
  fixedGreenDuration: number; // simulated seconds (default 15)
}

export interface ArrivalRates {
  N: number; // vehicles per simulated minute
  S: number;
  E: number;
  W: number;
}

export interface ScenarioConfig {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  intensity: 'Low' | 'Moderate' | 'High' | 'Directional' | 'Unbalanced' | 'Priority' | 'Custom';
  rates: ArrivalRates;
  duration: number; // simulated seconds
  timing: SignalTimingConfig;
  emergencyMode?: boolean;
  emergencyArrivalTime?: number;
  emergencyDirection?: Direction;
  isCustom?: boolean;
}

export interface ScheduledArrival {
  id: string;
  arrivalTime: number;
  direction: Direction;
  color: string;
  length: number;
  maxSpeed: number;
  isEmergency?: boolean;
}

export interface Vehicle {
  id: string;
  arrivalTime: number;
  direction: Direction;
  /** Distance from spawn point (0) toward exit (WORLD_LENGTH). Stop line is at STOP_LINE_POS. */
  position: number;
  speed: number;
  maxSpeed: number;
  length: number;
  color: string;
  status: VehicleStatus;
  waitingTime: number;
  exitTime: number | null;
  isEmergency: boolean;
}

export interface SimulationEvent {
  id: number;
  time: number;
  type:
    | 'arrival'
    | 'queue'
    | 'decision'
    | 'override'
    | 'signal'
    | 'exit'
    | 'emergency';
  message: string;
}

export interface QueueLengths {
  N: number;
  S: number;
  E: number;
  W: number;
}

export interface RewardConfig {
  /** Core academic reward: -waitingVehicles. Optional shaping disabled by default. */
  useShaping: boolean;
  switchPenalty: number; // applied only when useShaping=true
  throughputBonus: number; // applied only when useShaping=true
}

export interface TimeSeriesPoint {
  time: number;
  avgWaitTime: number;
  totalQueue: number;
  waitingVehicles: number;
  vehiclesPassed: number;
  cumulativeReward: number;
  queueN: number;
  queueS: number;
  queueE: number;
  queueW: number;
}

export interface SimulationMetrics {
  simTime: number;
  vehiclesSpawned: number;
  vehiclesPassed: number;
  vehiclesRemaining: number;
  currentWaitingVehicles: number;
  queueLengths: QueueLengths;
  avgWaitingTime: number; // completed vehicles only (simulated seconds)
  totalAccumulatedWaitTime: number; // completed + active vehicles (simulated seconds)
  maxWaitingTime: number; // across all observed vehicles
  avgQueueLength: number; // time-averaged total queue over elapsed decision steps
  maxQueueLength: number; // peak total queue observed
  throughputPerMin: number; // completed vehicles / (simTime / 60)
  signalSwitches: number;
  currentReward: number;
  cumulativeReward: number;
  directionalMaxQueues: QueueLengths;
  directionalAvgQueues: QueueLengths;
}

export interface ControllerDecision {
  requestedAction: Action;
  appliedAction: Action;
  reason: string;
  overrideApplied: boolean;
  overrideReason: string | null;
  qValues?: { KEEP: number; SWITCH: number };
  stateKey?: string;
  usedExploration?: boolean;
  emergencyOverride?: boolean;
}

export interface DecisionSnapshot {
  time: number;
  stateKey: string;
  queueLengths: QueueLengths;
  currentPhase: Phase;
  signalState: SignalState;
  timeInState: number;
  availableActions: Action[];
  requestedAction: Action;
  appliedAction: Action;
  overrideReason: string | null;
  qValues: { KEEP: number; SWITCH: number } | null;
  reward: number;
  waitingVehicles: number;
  recentEvents: string[];
  safetyConstraints: SignalTimingConfig;
  controllerMode: ControllerMode;
  modelStatus: ModelStatus;
}

export interface QTableEntry {
  KEEP: number;
  SWITCH: number;
  visits: number;
  keepVisits: number;
  switchVisits: number;
}

export type QTableData = Record<string, QTableEntry>;

export interface Hyperparameters {
  alpha: number;         // learning rate (0 < α <= 1), default 0.10
  gamma: number;         // discount factor (0 <= γ <= 1), default 0.95
  initialEpsilon: number; // default 1.00
  minEpsilon: number;    // default 0.05
  epsilonDecay: number;  // default 0.995 per episode
  episodes: number;      // default 500
  episodeDuration: number; // default 300 sim seconds
  decisionInterval: number; // default 1 sim second
  seed: number;          // default 42
}

export type ModelStatus = 'untrained' | 'training' | 'paused' | 'trained' | 'loaded';

export interface TrainingEpisodeRecord {
  episode: number;
  seed: number;
  epsilon: number;
  episodeReward: number;
  movingAvgReward: number;
  avgWaitingTime: number;
  vehiclesPassed: number;
  exploredStates: number;
  totalVisits: number;
  explorationCount: number;
  exploitationCount: number;
  signalSwitches: number;
}

export interface SavedModel {
  id: string;
  name: string;
  savedAt: string;
  scenarioId: string;
  scenarioName: string;
  hyperparameters: Hyperparameters;
  rewardConfig: RewardConfig;
  qTable: QTableData;
  episodesCompleted: number;
  exploredStates: number;
  finalEpsilon: number;
  history: TrainingEpisodeRecord[];
  explorationTotal: number;
  exploitationTotal: number;
}

export interface PairedEpisodeResult {
  seed: number;
  fixed: SimulationMetrics;
  ai: SimulationMetrics;
  improvementPct: number | null; // ((fixed - ai) / fixed) * 100
  fixedSeries: TimeSeriesPoint[];
  aiSeries: TimeSeriesPoint[];
}

export interface PairedComparisonResult {
  id: string;
  name: string;
  createdAt: string;
  scenario: ScenarioConfig;
  duration: number;
  seeds: number[];
  modelSummary: {
    status: ModelStatus;
    name: string;
    episodesCompleted: number;
    exploredStates: number;
    epsilonUsed: number;
    isUntrainedBaseline: boolean;
  };
  episodes: PairedEpisodeResult[];
  aggregate: {
    fixedMeanWait: number;
    aiMeanWait: number;
    fixedStdWait: number | null;
    aiStdWait: number | null;
    meanImprovementPct: number | null;
    stdImprovementPct: number | null;
    fixedMeanPassed: number;
    aiMeanPassed: number;
    fixedMeanQueue: number;
    aiMeanQueue: number;
    fixedMeanSwitches: number;
    aiMeanSwitches: number;
    fixedMeanReward: number;
    aiMeanReward: number;
    fixedMeanThroughput: number;
    aiMeanThroughput: number;
    fixedTotalWait: number;
    aiTotalWait: number;
    fixedMeanMaxQueue: number;
    aiMeanMaxQueue: number;
    fixedMeanMaxWait: number;
    aiMeanMaxWait: number;
    fixedMeanRemaining: number;
    aiMeanRemaining: number;
  };
  geminiAnalysis?: string;
}

export type ThemeMode = 'dark' | 'light' | 'bw';

export interface AppSettings {
  theme: ThemeMode;
  reducedMotion: boolean;
  defaultSpeed: number;
  defaultScenarioId: string;
  defaultDuration: number;
  defaultSeed: number;
  defaultTiming: SignalTimingConfig;
  defaultHyperparameters: Hyperparameters;
  defaultEvalEpisodes: number;
  movingAvgWindow: number;
  showGridOnCharts: boolean;
  rewardConfig: RewardConfig;
}

export interface AnalystMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  actionType?: 'explain-decision' | 'analyze-congestion' | 'compare-controllers' | 'generate-report' | 'ask';
  content: string;
  contextLabel?: string;
  timestamp: string;
  model?: string;
  snapshotUsed?: DecisionSnapshot | null;
}

export interface TrafficControllerInterface {
  readonly mode: ControllerMode;
  reset(): void;
  decide(context: ControllerContext): ControllerDecision;
}

export interface ControllerContext {
  time: number;
  currentPhase: Phase;
  signalState: SignalState;
  timeInState: number;
  queueLengths: QueueLengths;
  stateKey: string;
  canSwitch: boolean;
  mustSwitch: boolean;
  emergencyDirection: Direction | null;
}
