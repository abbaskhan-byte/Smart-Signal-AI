import type {
  ControllerDecision,
  DecisionSnapshot,
  Direction,
  ModelStatus,
  Phase,
  QueueLengths,
  RewardConfig,
  ScenarioConfig,
  ScheduledArrival,
  SimulationEvent,
  SimulationMetrics,
  TimeSeriesPoint,
  TrafficControllerInterface,
  Vehicle,
} from '../types/index';
import { cloneArrivalSchedule, generateScenarioSchedule } from './arrivalSchedule';
import { computeSimulationMetrics, type MetricAccumulatorState } from './metrics';
import { DEFAULT_REWARD_CONFIG, calculateReward } from './rewardCalculator';
import { SafeSignalController, getActiveGreenPhase, getLogicalPhase } from './signalController';
import { encodeState } from './stateEncoder';
import {
  ACCEL_RATE,
  CROSSING_END_POS,
  DECEL_RATE,
  MIN_GAP,
  STOP_LINE_POS,
  WAITING_SPEED_THRESHOLD,
  WORLD_LENGTH,
  isDirectionInPhase,
  isVehicleQueued,
} from './vehicle';

const DIRECTIONS: readonly Direction[] = ['N', 'S', 'E', 'W'];
const MAX_EVENT_LOG = 120;
const PHYSICS_DT = 0.1; // Fixed simulation physics step (simulated seconds)

export interface EnvironmentOptions {
  scenario: ScenarioConfig;
  seed: number;
  duration?: number;
  decisionInterval?: number;
  schedule?: readonly ScheduledArrival[];
  rewardConfig?: RewardConfig;
  initialPhase?: Phase;
  recordEvents?: boolean;
  recordSeries?: boolean;
  modelStatus?: ModelStatus;
}

export interface DecisionStepOutcome {
  previousStateKey: string;
  nextStateKey: string;
  decision: ControllerDecision;
  reward: number;
  waitingVehicles: number;
  isTerminal: boolean;
  /** True only when the controller had an unforced, legal green-phase choice (KEEP vs SWITCH). */
  wasControllable: boolean;
}

interface PendingTransition {
  stateKey: string;
  decision: ControllerDecision;
  wasControllable: boolean;
  switched: boolean;
}

/**
 * Layer 1: Deterministic Four-Way Traffic Intersection Environment.
 *
 * Completely independent of React and HTML Canvas so it can run in the browser
 * animation loop, inside a Web Worker for training, or inside Node.js unit tests.
 */
export class TrafficEnvironment {
  public readonly scenario: ScenarioConfig;
  public readonly seed: number;
  public readonly duration: number;
  public readonly decisionInterval: number;
  public readonly rewardConfig: RewardConfig;
  public readonly signal: SafeSignalController;

  public vehicles: Vehicle[] = [];
  public events: SimulationEvent[] = [];
  public timeSeries: TimeSeriesPoint[] = [];
  public lastDecision: ControllerDecision | null = null;
  public lastSnapshot: DecisionSnapshot | null = null;
  public currentStateKey = 'N:LOW|S:LOW|E:LOW|W:LOW|P:NS';

  public simTime = 0;
  public isComplete = false;

  private schedule: ScheduledArrival[];
  private nextArrivalIndex = 0;
  private deferredArrivals: Record<Direction, ScheduledArrival[]> = {
    N: [],
    S: [],
    E: [],
    W: [],
  };
  private decisionAccumulator = 0;
  private seriesAccumulator = 0;
  private statsStartTime = 0;
  private nextEventId = 1;
  private recordEvents: boolean;
  private recordSeries: boolean;
  private modelStatus: ModelStatus;
  private pendingTransition: PendingTransition | null = null;

  private acc: MetricAccumulatorState = {
    simTime: 0,
    vehiclesSpawned: 0,
    completedCount: 0,
    completedWaitSum: 0,
    maxWaitingTime: 0,
    queueSum: 0,
    queueSamples: 0,
    maxQueueLength: 0,
    directionalQueueSums: { N: 0, S: 0, E: 0, W: 0 },
    directionalMaxQueues: { N: 0, S: 0, E: 0, W: 0 },
    currentReward: 0,
    cumulativeReward: 0,
    signalSwitches: 0,
  };

  constructor(options: EnvironmentOptions) {
    this.scenario = options.scenario;
    this.seed = options.seed;
    this.duration = options.duration ?? options.scenario.duration;
    this.decisionInterval = options.decisionInterval ?? 1;
    this.rewardConfig = options.rewardConfig ?? DEFAULT_REWARD_CONFIG;
    this.recordEvents = options.recordEvents ?? true;
    this.recordSeries = options.recordSeries ?? true;
    this.modelStatus = options.modelStatus ?? 'untrained';
    this.signal = new SafeSignalController(
      options.scenario.timing,
      options.initialPhase ?? 'NS'
    );
    this.schedule = options.schedule
      ? cloneArrivalSchedule(options.schedule)
      : generateScenarioSchedule(options.scenario, options.seed, this.duration);
    this.reset(options.schedule);
  }

  reset(newSchedule?: readonly ScheduledArrival[]): void {
    if (newSchedule) {
      this.schedule = cloneArrivalSchedule(newSchedule);
    }
    this.vehicles = [];
    this.events = [];
    this.timeSeries = [];
    this.nextArrivalIndex = 0;
    this.deferredArrivals = { N: [], S: [], E: [], W: [] };
    this.simTime = 0;
    this.statsStartTime = 0;
    this.decisionAccumulator = 0;
    this.seriesAccumulator = 0;
    this.isComplete = false;
    this.lastDecision = null;
    this.lastSnapshot = null;
    this.pendingTransition = null;
    this.nextEventId = 1;
    this.signal.reset('NS');
    this.acc = {
      simTime: 0,
      vehiclesSpawned: 0,
      completedCount: 0,
      completedWaitSum: 0,
      maxWaitingTime: 0,
      queueSum: 0,
      queueSamples: 0,
      maxQueueLength: 0,
      directionalQueueSums: { N: 0, S: 0, E: 0, W: 0 },
      directionalMaxQueues: { N: 0, S: 0, E: 0, W: 0 },
      currentReward: 0,
      cumulativeReward: 0,
      signalSwitches: 0,
    };
    this.currentStateKey = encodeState(this.getQueueLengths(), getLogicalPhase(this.signal.state));
  }

  /** Resets accumulated statistics without removing vehicles currently in view. */
  resetStatistics(): void {
    this.statsStartTime = this.simTime;
    this.pendingTransition = null;
    for (const v of this.vehicles) {
      v.waitingTime = 0;
    }
    this.acc = {
      simTime: 0,
      vehiclesSpawned: this.vehicles.length,
      completedCount: 0,
      completedWaitSum: 0,
      maxWaitingTime: 0,
      queueSum: 0,
      queueSamples: 0,
      maxQueueLength: 0,
      directionalQueueSums: { N: 0, S: 0, E: 0, W: 0 },
      directionalMaxQueues: { N: 0, S: 0, E: 0, W: 0 },
      currentReward: 0,
      cumulativeReward: 0,
      signalSwitches: 0,
    };
    this.signal.switchCount = 0;
    this.timeSeries = [];
  }

  /** Keeps snapshot metadata aligned with the active model's training status. */
  setModelStatus(status: ModelStatus): void {
    this.modelStatus = status;
  }

  getQueueLengths(): QueueLengths {
    const q: QueueLengths = { N: 0, S: 0, E: 0, W: 0 };
    for (const v of this.vehicles) {
      if (isVehicleQueued(v)) {
        q[v.direction] += 1;
      }
    }
    return q;
  }

  getWaitingVehicleCount(): number {
    let count = 0;
    for (const v of this.vehicles) {
      if (v.status === 'waiting') count += 1;
    }
    return count;
  }

  getEmergencyDirection(): Direction | null {
    if (!this.scenario.emergencyMode) return null;
    for (const v of this.vehicles) {
      if (v.isEmergency && v.position <= CROSSING_END_POS) {
        return v.direction;
      }
    }
    return null;
  }

  getMetrics(): SimulationMetrics {
    this.acc.simTime = Math.max(0, this.simTime - this.statsStartTime);
    this.acc.signalSwitches = this.signal.switchCount;
    return computeSimulationMetrics(
      this.acc,
      this.vehicles,
      this.getQueueLengths(),
      this.getWaitingVehicleCount()
    );
  }

  /**
   * Advances the simulation by `elapsed` simulated seconds using fixed physics substeps
   * and invokes `controller` at each `decisionInterval` boundary.
   *
   * Optionally calls `onTransition` so the Q-Learning trainer can update its Q-Table
   * cleanly during training while remaining frozen during evaluation.
   */
  step(
    elapsed: number,
    controller: TrafficControllerInterface,
    onTransition?: (outcome: DecisionStepOutcome) => void
  ): void {
    if (this.isComplete || elapsed <= 0) return;

    let remaining = Math.min(elapsed, Math.max(0, this.duration - this.simTime));
    while (remaining > 1e-6 && !this.isComplete) {
      const dt = Math.min(PHYSICS_DT, remaining);
      this.advancePhysics(dt);
      this.simTime += dt;
      this.decisionAccumulator += dt;
      this.seriesAccumulator += dt;
      remaining -= dt;

      if (this.simTime >= this.duration - 1e-6) {
        this.simTime = this.duration;
        this.isComplete = true;
      }

      if (
        this.decisionAccumulator >= this.decisionInterval - 1e-6 ||
        this.isComplete
      ) {
        this.decisionAccumulator = Math.max(0, this.decisionAccumulator - this.decisionInterval);
        const outcome = this.runDecisionBoundary(controller, this.isComplete);
        if (onTransition && outcome) {
          onTransition(outcome);
        }
      }

      if (this.recordSeries && (this.seriesAccumulator >= 5 - 1e-6 || this.isComplete)) {
        this.seriesAccumulator = 0;
        const m = this.getMetrics();
        const totalQueue =
          m.queueLengths.N + m.queueLengths.S + m.queueLengths.E + m.queueLengths.W;
        this.timeSeries.push({
          time: Math.round(this.simTime),
          avgWaitTime: Number(m.avgWaitingTime.toFixed(2)),
          totalQueue,
          waitingVehicles: m.currentWaitingVehicles,
          vehiclesPassed: m.vehiclesPassed,
          cumulativeReward: Number(m.cumulativeReward.toFixed(1)),
          queueN: m.queueLengths.N,
          queueS: m.queueLengths.S,
          queueE: m.queueLengths.E,
          queueW: m.queueLengths.W,
        });
      }
    }
  }

  private runDecisionBoundary(
    controller: TrafficControllerInterface,
    isTerminal: boolean
  ): DecisionStepOutcome | null {
    // 1. Observe the consequence of the previous interval's applied action FIRST.
    //    This ensures (s_t, a_t, r_{t+1}, s_{t+1}) reflects actual traffic physics
    //    executed during the interval after a_t was applied (no off-by-one MDP lag).
    const queuesNow = this.getQueueLengths();
    const waitingNow = this.getWaitingVehicleCount();
    const phaseNow = getLogicalPhase(this.signal.state);
    const stateKeyNow = encodeState(queuesNow, phaseNow);
    const emergencyDir = this.getEmergencyDirection();

    const pending = this.pendingTransition;
    const reward = calculateReward(waitingNow, this.rewardConfig, {
      switched: pending ? pending.switched : false,
    });

    this.acc.currentReward = reward;
    this.acc.cumulativeReward += reward;
    const totalQueue = queuesNow.N + queuesNow.S + queuesNow.E + queuesNow.W;
    this.acc.queueSum += totalQueue;
    this.acc.queueSamples += 1;
    this.acc.maxQueueLength = Math.max(this.acc.maxQueueLength, totalQueue);
    for (const d of DIRECTIONS) {
      this.acc.directionalQueueSums[d] += queuesNow[d];
      this.acc.directionalMaxQueues[d] = Math.max(
        this.acc.directionalMaxQueues[d],
        queuesNow[d]
      );
    }

    const completedOutcome: DecisionStepOutcome | null = pending
      ? {
          previousStateKey: pending.stateKey,
          nextStateKey: stateKeyNow,
          decision: pending.decision,
          reward,
          waitingVehicles: waitingNow,
          isTerminal,
          wasControllable: pending.wasControllable,
        }
      : null;

    this.pendingTransition = null;
    this.currentStateKey = stateKeyNow;

    // On terminal boundary, flush pending transition and do not queue a new action.
    if (isTerminal) {
      if (this.lastSnapshot) {
        this.lastSnapshot = {
          ...this.lastSnapshot,
          time: Number(this.simTime.toFixed(1)),
          reward,
          waitingVehicles: waitingNow,
          recentEvents: this.events.slice(-8).map((e) => `[${e.time.toFixed(1)}s] ${e.message}`),
          modelStatus: this.modelStatus,
        };
      }
      return completedOutcome;
    }

    // 2. Choose the next action for the upcoming interval.
    const isClearance =
      this.signal.state === 'NS_YELLOW' ||
      this.signal.state === 'EW_YELLOW' ||
      this.signal.state === 'ALL_RED_TO_EW' ||
      this.signal.state === 'ALL_RED_TO_NS';
    const canSwitch = this.signal.canRequestSwitch();
    const mustSwitch = this.signal.mustSwitch();
    const hasLegalChoice = !isClearance && canSwitch && !mustSwitch && emergencyDir === null;

    const rawDecision =
      controller.mode === 'qlearning' && !hasLegalChoice
        ? {
            requestedAction: mustSwitch ? ('SWITCH' as const) : ('KEEP' as const),
            usedExploration: false,
            qValues: undefined,
            reason: isClearance
              ? 'Signal in clearance interval (yellow/all-red); action locked.'
              : emergencyDir !== null
                ? `Emergency priority active for ${emergencyDir} approach.`
                : mustSwitch
                  ? 'Maximum green duration reached; forced switch required.'
                  : 'Minimum green duration active; HOLD required.',
          }
        : controller.decide({
            time: this.simTime,
            currentPhase: phaseNow,
            signalState: this.signal.state,
            timeInState: this.signal.timeInState,
            queueLengths: queuesNow,
            stateKey: stateKeyNow,
            canSwitch,
            mustSwitch,
            emergencyDirection: emergencyDir,
          });

    const signalRes = this.signal.applyAction(rawDecision.requestedAction, emergencyDir);

    const decision: ControllerDecision = {
      ...rawDecision,
      appliedAction: signalRes.appliedAction,
      overrideApplied: signalRes.overrideApplied,
      overrideReason: signalRes.overrideReason,
      emergencyOverride: signalRes.emergencyOverride,
    };

    if (signalRes.stateChanged) {
      this.logEvent(
        signalRes.emergencyOverride ? 'emergency' : 'signal',
        `${this.formatSignal(signalRes.newState)} started (${signalRes.emergencyOverride ? 'emergency override' : 'safe transition'}).`
      );
    }

    if (signalRes.overrideApplied && signalRes.overrideReason) {
      this.logEvent(
        signalRes.emergencyOverride ? 'emergency' : 'override',
        signalRes.overrideReason
      );
    } else if (controller.mode === 'qlearning' && hasLegalChoice) {
      this.logEvent(
        'decision',
        `AI ${rawDecision.usedExploration ? 'explored' : 'selected'} ${rawDecision.requestedAction} on ${stateKeyNow}`
      );
    }

    this.lastDecision = decision;

    // Queue this transition so its reward & nextState are measured after physics advances.
    this.pendingTransition = {
      stateKey: stateKeyNow,
      decision,
      wasControllable: hasLegalChoice && !signalRes.overrideApplied,
      switched: signalRes.appliedAction === 'SWITCH' && signalRes.stateChanged,
    };

    const availableActions: Array<'KEEP' | 'SWITCH'> = canSwitch
      ? ['KEEP', 'SWITCH']
      : ['KEEP'];

    this.lastSnapshot = {
      time: Number(this.simTime.toFixed(1)),
      stateKey: stateKeyNow,
      queueLengths: { ...queuesNow },
      currentPhase: phaseNow,
      signalState: this.signal.state,
      timeInState: Number(this.signal.timeInState.toFixed(1)),
      availableActions,
      requestedAction: decision.requestedAction,
      appliedAction: decision.appliedAction,
      overrideReason: decision.overrideReason,
      qValues: decision.qValues ? { ...decision.qValues } : null,
      reward,
      waitingVehicles: waitingNow,
      recentEvents: this.events.slice(-8).map((e) => `[${e.time.toFixed(1)}s] ${e.message}`),
      safetyConstraints: { ...this.scenario.timing },
      controllerMode: controller.mode,
      modelStatus: this.modelStatus,
    };

    return completedOutcome;
  }

  private advancePhysics(dt: number): void {
    // 1. Advance signal clearance timers
    const sigAdv = this.signal.advance(dt);
    if (sigAdv.stateChanged) {
      this.logEvent('signal', `${this.formatSignal(sigAdv.newState)} activated.`);
    }

    // 2. Move due scheduled arrivals into per-direction entry buffers so a backed-up
    //    lane NEVER blocks unblocked perpendicular or opposing approaches.
    while (
      this.nextArrivalIndex < this.schedule.length &&
      this.schedule[this.nextArrivalIndex].arrivalTime <= this.simTime + dt + 1e-6
    ) {
      const arrival = this.schedule[this.nextArrivalIndex];
      this.nextArrivalIndex += 1;
      this.deferredArrivals[arrival.direction].push(arrival);
    }

    for (const dir of DIRECTIONS) {
      const queue = this.deferredArrivals[dir];
      while (queue.length > 0 && this.canSpawnInLane(dir, queue[0].length)) {
        const arrival = queue.shift()!;
        const v: Vehicle = {
          id: arrival.id,
          arrivalTime: this.simTime,
          direction: arrival.direction,
          position: 0,
          speed: arrival.maxSpeed * 0.85,
          maxSpeed: arrival.maxSpeed,
          length: arrival.length,
          color: arrival.color,
          status: 'approaching',
          waitingTime: 0,
          exitTime: null,
          isEmergency: Boolean(arrival.isEmergency),
        };
        this.vehicles.push(v);
        this.acc.vehiclesSpawned += 1;
        this.logEvent(
          v.isEmergency ? 'emergency' : 'arrival',
          v.isEmergency
            ? `Emergency vehicle ${v.id} entered ${v.direction} approach.`
            : `Vehicle ${v.id} arrived from ${v.direction}.`
        );
      }
    }

    // 3. Update vehicles per direction from front to back
    const activeGreen = getActiveGreenPhase(this.signal.state);
    const exitingIds = new Set<string>();

    for (const dir of DIRECTIONS) {
      const laneVehicles = this.vehicles
        .filter((v) => v.direction === dir)
        .sort((a, b) => b.position - a.position);

      const dirHasGreen = activeGreen !== null && isDirectionInPhase(dir, activeGreen);
      const dirHasYellow =
        (this.signal.state === 'NS_YELLOW' && isDirectionInPhase(dir, 'NS')) ||
        (this.signal.state === 'EW_YELLOW' && isDirectionInPhase(dir, 'EW'));

      for (let i = 0; i < laneVehicles.length; i += 1) {
        const v = laneVehicles[i];
        const lead = i > 0 ? laneVehicles[i - 1] : null;
        const prevStatus = v.status;

        // Calculate maximum allowed position due to lead vehicle spacing
        let maxPos = WORLD_LENGTH + 20;
        if (lead) {
          maxPos = lead.position - lead.length - MIN_GAP;
        }

        // Stop-line constraint if vehicle is still behind stop line
        const beforeStopLine = v.position <= STOP_LINE_POS + 0.25;
        if (beforeStopLine) {
          if (!dirHasGreen) {
            if (dirHasYellow) {
              // Yellow safety rule: stop if comfortable braking distance permits, else clear safely
              const distToLine = STOP_LINE_POS - v.position;
              const stopDist = (v.speed * v.speed) / (2 * DECEL_RATE);
              if (distToLine >= stopDist * 0.8) {
                maxPos = Math.min(maxPos, STOP_LINE_POS);
              }
            } else {
              maxPos = Math.min(maxPos, STOP_LINE_POS);
            }
          }
        }

        const gapToObstacle = maxPos - v.position;
        let targetSpeed = v.maxSpeed;
        if (gapToObstacle <= 0.1) {
          targetSpeed = 0;
        } else if (gapToObstacle < 18) {
          // Smooth kinematic approach toward stop line / lead bumper
          targetSpeed = Math.min(
            v.maxSpeed,
            Math.sqrt(Math.max(0, 2 * DECEL_RATE * (gapToObstacle - 0.05)))
          );
        }

        if (targetSpeed < v.speed) {
          v.speed = Math.max(targetSpeed, v.speed - DECEL_RATE * dt * 1.4);
        } else {
          v.speed = Math.min(targetSpeed, v.speed + ACCEL_RATE * dt);
        }

        let nextPos = v.position + v.speed * dt;
        if (nextPos > maxPos) {
          nextPos = maxPos;
          v.speed = 0;
        }
        v.position = Math.max(v.position, nextPos);

        // Update vehicle status
        if (v.position >= WORLD_LENGTH) {
          v.status = 'exited';
          v.exitTime = this.simTime;
          exitingIds.add(v.id);
          this.acc.completedCount += 1;
          this.acc.completedWaitSum += v.waitingTime;
          this.acc.maxWaitingTime = Math.max(this.acc.maxWaitingTime, v.waitingTime);
          this.logEvent(
            'exit',
            `Vehicle ${v.id} exited (${v.waitingTime.toFixed(1)}s wait).`
          );
        } else if (v.position > STOP_LINE_POS + 0.5 && v.position <= CROSSING_END_POS) {
          v.status = 'crossing';
        } else if (v.position <= STOP_LINE_POS + 0.5 && v.speed < WAITING_SPEED_THRESHOLD) {
          v.status = 'waiting';
          v.waitingTime += dt;
          this.acc.maxWaitingTime = Math.max(this.acc.maxWaitingTime, v.waitingTime);
          if (prevStatus !== 'waiting') {
            this.logEvent('queue', `Vehicle ${v.id} entered ${v.direction} queue.`);
          }
        } else {
          v.status = 'approaching';
        }
      }
    }

    if (exitingIds.size > 0) {
      this.vehicles = this.vehicles.filter((v) => !exitingIds.has(v.id));
    }
  }

  private canSpawnInLane(dir: Direction, length: number): boolean {
    for (const v of this.vehicles) {
      if (v.direction === dir && v.position < length + MIN_GAP + 1.0) {
        return false;
      }
    }
    return true;
  }

  private formatSignal(state: string): string {
    switch (state) {
      case 'NS_GREEN':
        return 'North–South GREEN';
      case 'NS_YELLOW':
        return 'North–South YELLOW';
      case 'ALL_RED_TO_EW':
        return 'All-Red clearance (to East–West)';
      case 'EW_GREEN':
        return 'East–West GREEN';
      case 'EW_YELLOW':
        return 'East–West YELLOW';
      case 'ALL_RED_TO_NS':
        return 'All-Red clearance (to North–South)';
      default:
        return state;
    }
  }

  private logEvent(type: SimulationEvent['type'], message: string): void {
    if (!this.recordEvents) return;
    this.events.push({
      id: this.nextEventId++,
      time: Number(this.simTime.toFixed(1)),
      type,
      message,
    });
    if (this.events.length > MAX_EVENT_LOG) {
      this.events.splice(0, this.events.length - MAX_EVENT_LOG);
    }
  }
}
