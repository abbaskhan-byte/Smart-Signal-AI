import type {
  Action,
  ControllerContext,
  ControllerDecision,
  Hyperparameters,
  QTableData,
  QTableEntry,
  TrafficControllerInterface,
} from '../types/index';
import { SeededRandom } from './seededRandom';
import { getAllStateKeys } from './stateEncoder';

export const DEFAULT_HYPERPARAMETERS: Hyperparameters = {
  alpha: 0.1,
  gamma: 0.95,
  initialEpsilon: 1.0,
  minEpsilon: 0.05,
  epsilonDecay: 0.995,
  episodes: 500,
  episodeDuration: 300,
  decisionInterval: 1,
  seed: 42,
};

export const ACTIONS: readonly Action[] = ['KEEP', 'SWITCH'];

export function createEmptyQTable(): QTableData {
  const table: QTableData = {};
  for (const key of getAllStateKeys()) {
    table[key] = { KEEP: 0, SWITCH: 0, visits: 0, keepVisits: 0, switchVisits: 0 };
  }
  return table;
}

export function cloneQTable(source: QTableData): QTableData {
  const copy: QTableData = {};
  for (const key of getAllStateKeys()) {
    const entry = source[key];
    copy[key] = entry
      ? {
          KEEP: Number(entry.KEEP) || 0,
          SWITCH: Number(entry.SWITCH) || 0,
          visits: Number(entry.visits) || 0,
          keepVisits: Number(entry.keepVisits) || 0,
          switchVisits: Number(entry.switchVisits) || 0,
        }
      : { KEEP: 0, SWITCH: 0, visits: 0, keepVisits: 0, switchVisits: 0 };
  }
  return copy;
}

export function validateHyperparameters(hp: Hyperparameters): string[] {
  const errors: string[] = [];
  if (!(hp.alpha > 0 && hp.alpha <= 1)) {
    errors.push('Learning rate (α) must be greater than 0 and at most 1.');
  }
  if (!(hp.gamma >= 0 && hp.gamma <= 1)) {
    errors.push('Discount factor (γ) must be between 0 and 1.');
  }
  if (!(hp.initialEpsilon >= 0 && hp.initialEpsilon <= 1)) {
    errors.push('Initial epsilon must be between 0 and 1.');
  }
  if (!(hp.minEpsilon >= 0 && hp.minEpsilon <= 1)) {
    errors.push('Minimum epsilon must be between 0 and 1.');
  }
  if (hp.minEpsilon > hp.initialEpsilon) {
    errors.push('Minimum epsilon cannot exceed initial epsilon.');
  }
  if (!(hp.epsilonDecay > 0 && hp.epsilonDecay <= 1)) {
    errors.push('Epsilon decay must be greater than 0 and at most 1.');
  }
  if (!Number.isInteger(hp.episodes) || hp.episodes < 1 || hp.episodes > 5000) {
    errors.push('Training episodes must be an integer between 1 and 5000.');
  }
  if (!Number.isInteger(hp.episodeDuration) || hp.episodeDuration < 30 || hp.episodeDuration > 1800) {
    errors.push('Episode duration must be an integer between 30 and 1800 simulated seconds.');
  }
  if (!(hp.decisionInterval >= 1 && hp.decisionInterval <= 10)) {
    errors.push('Decision interval must be between 1 and 10 simulated seconds.');
  }
  if (!Number.isFinite(hp.seed)) {
    errors.push('Random seed must be a valid number.');
  }
  return errors;
}

/** Validates an imported JSON object representing a Q-Table. */
export function validateImportedQTable(raw: unknown): {
  valid: boolean;
  error?: string;
  qTable?: QTableData;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Imported JSON must be an object.' };
  }
  const obj = raw as Record<string, unknown>;
  const candidate =
    obj.qTable && typeof obj.qTable === 'object'
      ? (obj.qTable as Record<string, unknown>)
      : obj;

  const validKeys = new Set(getAllStateKeys());
  const keys = Object.keys(candidate);
  if (keys.length === 0) {
    return { valid: false, error: 'Q-Table contains no state entries.' };
  }

  let matchedCount = 0;
  const cleaned = createEmptyQTable();
  for (const key of keys) {
    if (!validKeys.has(key)) continue;
    const entry = candidate[key];
    if (!entry || typeof entry !== 'object') {
      return { valid: false, error: `Invalid entry for state ${key}.` };
    }
    const e = entry as Record<string, unknown>;
    if (typeof e.KEEP !== 'number' || !Number.isFinite(e.KEEP)) {
      return { valid: false, error: `Invalid KEEP Q-value for state ${key}.` };
    }
    if (typeof e.SWITCH !== 'number' || !Number.isFinite(e.SWITCH)) {
      return { valid: false, error: `Invalid SWITCH Q-value for state ${key}.` };
    }
    cleaned[key] = {
      KEEP: e.KEEP,
      SWITCH: e.SWITCH,
      visits: typeof e.visits === 'number' && Number.isFinite(e.visits) ? Math.max(0, Math.floor(e.visits)) : 0,
      keepVisits:
        typeof e.keepVisits === 'number' && Number.isFinite(e.keepVisits)
          ? Math.max(0, Math.floor(e.keepVisits))
          : 0,
      switchVisits:
        typeof e.switchVisits === 'number' && Number.isFinite(e.switchVisits)
          ? Math.max(0, Math.floor(e.switchVisits))
          : 0,
    };
    matchedCount += 1;
  }

  if (matchedCount === 0) {
    return {
      valid: false,
      error: 'No valid SmartSignal AI state keys found (expected N:LOW|S:...|E:...|W:...|P:NS).',
    };
  }

  return { valid: true, qTable: cleaned };
}

/**
 * Genuine Tabular Q-Learning Reinforcement Learning Agent.
 *
 * Update Rule:
 *   Q(s, a) ← Q(s, a) + α * [r + γ * max_a' Q(s', a') − Q(s, a)]
 * For terminal transitions:
 *   Q(s, a) ← Q(s, a) + α * [r − Q(s, a)]
 *
 * Stores the requested action in the transition while the SafeSignalController
 * deterministically enforces min-green, max-green, yellow, and all-red safety.
 */
export class QLearningAgent implements TrafficControllerInterface {
  public readonly mode = 'qlearning' as const;
  public qTable: QTableData;
  public alpha: number;
  public gamma: number;
  public epsilon: number;
  public minEpsilon: number;
  public epsilonDecay: number;
  public frozen: boolean;
  public explorationCount = 0;
  public exploitationCount = 0;
  private rng: SeededRandom;

  constructor(options?: {
    alpha?: number;
    gamma?: number;
    epsilon?: number;
    minEpsilon?: number;
    epsilonDecay?: number;
    seed?: number;
    qTable?: QTableData;
    frozen?: boolean;
  }) {
    this.alpha = options?.alpha ?? DEFAULT_HYPERPARAMETERS.alpha;
    this.gamma = options?.gamma ?? DEFAULT_HYPERPARAMETERS.gamma;
    this.epsilon = options?.epsilon ?? 0; // default 0 for safe evaluation/inference
    this.minEpsilon = options?.minEpsilon ?? DEFAULT_HYPERPARAMETERS.minEpsilon;
    this.epsilonDecay = options?.epsilonDecay ?? DEFAULT_HYPERPARAMETERS.epsilonDecay;
    this.frozen = options?.frozen ?? true;
    this.qTable = options?.qTable ? cloneQTable(options.qTable) : createEmptyQTable();
    this.rng = new SeededRandom(options?.seed ?? 42);
  }

  reset(): void {
    // Keep learned Q-Table intact across episodes; only callers explicitly resetTable().
  }

  resetTable(): void {
    this.qTable = createEmptyQTable();
    this.explorationCount = 0;
    this.exploitationCount = 0;
  }

  setSeed(seed: number): void {
    this.rng = new SeededRandom(seed);
  }

  getEntry(stateKey: string): QTableEntry {
    if (!this.qTable[stateKey]) {
      this.qTable[stateKey] = { KEEP: 0, SWITCH: 0, visits: 0, keepVisits: 0, switchVisits: 0 };
    }
    return this.qTable[stateKey];
  }

  getQValues(stateKey: string): { KEEP: number; SWITCH: number } {
    const entry = this.getEntry(stateKey);
    return { KEEP: entry.KEEP, SWITCH: entry.SWITCH };
  }

  getExploredStateCount(): number {
    let count = 0;
    for (const key of Object.keys(this.qTable)) {
      if (this.qTable[key].visits > 0) count += 1;
    }
    return count;
  }

  getTotalVisits(): number {
    let total = 0;
    for (const key of Object.keys(this.qTable)) {
      total += this.qTable[key].visits;
    }
    return total;
  }

  /**
   * Epsilon-greedy action selection with deterministic tie-breaking via SeededRandom.
   */
  selectAction(stateKey: string): { action: Action; usedExploration: boolean; qValues: { KEEP: number; SWITCH: number } } {
    const entry = this.getEntry(stateKey);
    const qValues = { KEEP: entry.KEEP, SWITCH: entry.SWITCH };

    if (this.epsilon > 0 && this.rng.next() < this.epsilon) {
      const action: Action = this.rng.next() < 0.5 ? 'KEEP' : 'SWITCH';
      this.explorationCount += 1;
      return { action, usedExploration: true, qValues };
    }

    this.exploitationCount += 1;
    if (Math.abs(entry.KEEP - entry.SWITCH) < 1e-12) {
      const action: Action = this.rng.next() < 0.5 ? 'KEEP' : 'SWITCH';
      return { action, usedExploration: false, qValues };
    }

    const action: Action = entry.KEEP > entry.SWITCH ? 'KEEP' : 'SWITCH';
    return { action, usedExploration: false, qValues };
  }

  /**
   * Performs one tabular Q-Learning update step.
   * Terminal transitions omit the discounted next-state bootstrap term.
   */
  update(
    stateKey: string,
    action: Action,
    reward: number,
    nextStateKey: string,
    isTerminal: boolean
  ): number {
    if (this.frozen) {
      return this.getEntry(stateKey)[action];
    }

    const current = this.getEntry(stateKey);
    const oldQ = current[action];

    let target: number;
    if (isTerminal) {
      target = reward;
    } else {
      const next = this.getEntry(nextStateKey);
      const maxNextQ = Math.max(next.KEEP, next.SWITCH);
      target = reward + this.gamma * maxNextQ;
    }

    const newQ = oldQ + this.alpha * (target - oldQ);
    current[action] = newQ;
    current.visits += 1;
    if (action === 'KEEP') {
      current.keepVisits += 1;
    } else {
      current.switchVisits += 1;
    }
    return newQ;
  }

  /** Multiplies epsilon by epsilonDecay after each episode, floored at minEpsilon. */
  decayEpsilon(): number {
    this.epsilon = Math.max(this.minEpsilon, this.epsilon * this.epsilonDecay);
    return this.epsilon;
  }

  /** Implements TrafficControllerInterface for the simulation environment. */
  decide(context: ControllerContext): ControllerDecision {
    const selection = this.selectAction(context.stateKey);
    const q = selection.qValues;
    const reason = selection.usedExploration
      ? `Exploration (ε=${this.epsilon.toFixed(2)}): randomly selected ${selection.action}.`
      : `Greedy policy (ε=${this.epsilon.toFixed(2)}): KEEP=${q.KEEP.toFixed(2)}, SWITCH=${q.SWITCH.toFixed(2)} → ${selection.action}.`;

    return {
      requestedAction: selection.action,
      appliedAction: selection.action,
      reason,
      overrideApplied: false,
      overrideReason: null,
      qValues: q,
      stateKey: context.stateKey,
      usedExploration: selection.usedExploration,
    };
  }
}
