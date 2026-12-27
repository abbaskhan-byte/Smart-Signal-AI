import type { Action, Direction, Phase, SignalState, SignalTimingConfig } from '../types/index';

export const DEFAULT_SIGNAL_TIMING: SignalTimingConfig = {
  minGreen: 5,
  maxGreen: 30,
  yellowDuration: 3,
  allRedDuration: 1,
  fixedGreenDuration: 15,
};

export interface SignalStepResult {
  stateChanged: boolean;
  previousState: SignalState;
  newState: SignalState;
  overrideApplied: boolean;
  overrideReason: string | null;
  appliedAction: Action;
  phaseSwitchCompleted: boolean;
  emergencyOverride: boolean;
}

/** Returns which axis currently holds a green light, or null during yellow/all-red. */
export function getActiveGreenPhase(state: SignalState): Phase | null {
  if (state === 'NS_GREEN') return 'NS';
  if (state === 'EW_GREEN') return 'EW';
  return null;
}

/** Returns the logical current or last green phase for state encoding. */
export function getLogicalPhase(state: SignalState): Phase {
  if (state === 'NS_GREEN' || state === 'NS_YELLOW' || state === 'ALL_RED_TO_EW') {
    return 'NS';
  }
  return 'EW';
}

/** Safety invariant check: perpendicular phases can NEVER be green simultaneously. */
export function hasConflictingGreen(state: SignalState): boolean {
  const nsGreen = state === 'NS_GREEN';
  const ewGreen = state === 'EW_GREEN';
  return nsGreen && ewGreen;
}

/**
 * Deterministic Signal Safety Controller.
 *
 * Enforces:
 * - Minimum green duration before a phase may switch.
 * - Maximum green duration forcing a safe switch to prevent starvation.
 * - Mandatory yellow clearance transition.
 * - Mandatory all-red clearance interval before activating the perpendicular green phase.
 * - Optional rule-based Emergency Vehicle Priority override (never bypassing yellow/all-red).
 *
 * Safety constraints ALWAYS override agent decisions.
 */
export class SafeSignalController {
  public state: SignalState = 'NS_GREEN';
  public timeInState = 0;
  public switchCount = 0;
  public readonly timing: SignalTimingConfig;

  constructor(timing: SignalTimingConfig = DEFAULT_SIGNAL_TIMING, initialPhase: Phase = 'NS') {
    this.timing = { ...timing };
    this.reset(initialPhase);
  }

  reset(initialPhase: Phase = 'NS'): void {
    this.state = initialPhase === 'NS' ? 'NS_GREEN' : 'EW_GREEN';
    this.timeInState = 0;
    this.switchCount = 0;
  }

  canRequestSwitch(): boolean {
    return (
      (this.state === 'NS_GREEN' || this.state === 'EW_GREEN') &&
      this.timeInState >= this.timing.minGreen - 1e-6
    );
  }

  mustSwitch(): boolean {
    return (
      (this.state === 'NS_GREEN' || this.state === 'EW_GREEN') &&
      this.timeInState >= this.timing.maxGreen - 1e-6
    );
  }

  /**
   * Resolves a requested action at a decision boundary (e.g., every 1s).
   * Transitions only begin here for green states; yellow/all-red advance automatically in advance().
   */
  applyAction(
    requestedAction: Action,
    emergencyDirection: Direction | null = null
  ): SignalStepResult {
    const previousState = this.state;
    let overrideApplied = false;
    let overrideReason: string | null = null;
    let appliedAction: Action = requestedAction;
    let emergencyOverride = false;

    if (this.state !== 'NS_GREEN' && this.state !== 'EW_GREEN') {
      overrideApplied = true;
      overrideReason = `Transition locked during ${this.state.replace(/_/g, ' ')} clearance interval.`;
      appliedAction = 'KEEP';
      return {
        stateChanged: false,
        previousState,
        newState: this.state,
        overrideApplied,
        overrideReason,
        appliedAction,
        phaseSwitchCompleted: false,
        emergencyOverride: false,
      };
    }

    const currentPhase: Phase = this.state === 'NS_GREEN' ? 'NS' : 'EW';

    // Optional rule-based emergency vehicle priority extension (still enforces yellow/all-red)
    if (emergencyDirection) {
      const emergencyPhase: Phase =
        emergencyDirection === 'N' || emergencyDirection === 'S' ? 'NS' : 'EW';
      if (emergencyPhase !== currentPhase && this.timeInState >= this.timing.minGreen - 1e-6) {
        this.startYellow(currentPhase);
        return {
          stateChanged: true,
          previousState,
          newState: this.state,
          overrideApplied: true,
          overrideReason: `Emergency priority rule requested safe transition to ${emergencyPhase}.`,
          appliedAction: 'SWITCH',
          phaseSwitchCompleted: false,
          emergencyOverride: true,
        };
      }
      if (emergencyPhase === currentPhase && requestedAction === 'SWITCH') {
        return {
          stateChanged: false,
          previousState,
          newState: this.state,
          overrideApplied: true,
          overrideReason: `Emergency priority rule held ${currentPhase} green until vehicle clears.`,
          appliedAction: 'KEEP',
          phaseSwitchCompleted: false,
          emergencyOverride: true,
        };
      }
      emergencyOverride = emergencyPhase === currentPhase;
    }

    // Enforce maximum green safety constraint
    if (this.mustSwitch()) {
      if (requestedAction === 'KEEP') {
        overrideApplied = true;
        overrideReason = `Maximum green (${this.timing.maxGreen}s) reached; forced safe switch.`;
      }
      this.startYellow(currentPhase);
      appliedAction = 'SWITCH';
      return {
        stateChanged: true,
        previousState,
        newState: this.state,
        overrideApplied,
        overrideReason,
        appliedAction,
        phaseSwitchCompleted: false,
        emergencyOverride,
      };
    }

    // Enforce minimum green safety constraint
    if (requestedAction === 'SWITCH' && !this.canRequestSwitch()) {
      overrideApplied = true;
      overrideReason = `Minimum green (${this.timing.minGreen}s) enforced (${this.timeInState.toFixed(1)}s elapsed).`;
      appliedAction = 'KEEP';
      return {
        stateChanged: false,
        previousState,
        newState: this.state,
        overrideApplied,
        overrideReason,
        appliedAction,
        phaseSwitchCompleted: false,
        emergencyOverride,
      };
    }

    if (requestedAction === 'SWITCH') {
      this.startYellow(currentPhase);
      return {
        stateChanged: true,
        previousState,
        newState: this.state,
        overrideApplied: false,
        overrideReason: null,
        appliedAction: 'SWITCH',
        phaseSwitchCompleted: false,
        emergencyOverride,
      };
    }

    return {
      stateChanged: false,
      previousState,
      newState: this.state,
      overrideApplied,
      overrideReason,
      appliedAction: 'KEEP',
      phaseSwitchCompleted: false,
      emergencyOverride,
    };
  }

  /** Advances the signal timer by dt simulated seconds and progresses yellow/all-red transitions. */
  advance(dt: number): SignalStepResult {
    const previousState = this.state;
    this.timeInState += dt;
    let phaseSwitchCompleted = false;

    if (this.state === 'NS_YELLOW' && this.timeInState >= this.timing.yellowDuration - 1e-6) {
      this.state = 'ALL_RED_TO_EW';
      this.timeInState = 0;
    } else if (
      this.state === 'ALL_RED_TO_EW' &&
      this.timeInState >= this.timing.allRedDuration - 1e-6
    ) {
      this.state = 'EW_GREEN';
      this.timeInState = 0;
      this.switchCount += 1;
      phaseSwitchCompleted = true;
    } else if (this.state === 'EW_YELLOW' && this.timeInState >= this.timing.yellowDuration - 1e-6) {
      this.state = 'ALL_RED_TO_NS';
      this.timeInState = 0;
    } else if (
      this.state === 'ALL_RED_TO_NS' &&
      this.timeInState >= this.timing.allRedDuration - 1e-6
    ) {
      this.state = 'NS_GREEN';
      this.timeInState = 0;
      this.switchCount += 1;
      phaseSwitchCompleted = true;
    }

    return {
      stateChanged: this.state !== previousState,
      previousState,
      newState: this.state,
      overrideApplied: false,
      overrideReason: null,
      appliedAction: 'KEEP',
      phaseSwitchCompleted,
      emergencyOverride: false,
    };
  }

  private startYellow(currentPhase: Phase): void {
    this.state = currentPhase === 'NS' ? 'NS_YELLOW' : 'EW_YELLOW';
    this.timeInState = 0;
  }
}
