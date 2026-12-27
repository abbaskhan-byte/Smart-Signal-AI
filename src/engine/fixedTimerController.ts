import type { ControllerContext, ControllerDecision, TrafficControllerInterface } from '../types/index';

/**
 * Traditional Fixed-Time Signal Controller.
 *
 * Cycles North–South green → Yellow → All-red → East–West green → Yellow → All-red
 * using a fixed green duration regardless of observed traffic queues.
 */
export class FixedTimerController implements TrafficControllerInterface {
  public readonly mode = 'fixed' as const;
  private readonly fixedGreenDuration: number;

  constructor(fixedGreenDuration: number) {
    this.fixedGreenDuration = fixedGreenDuration;
  }

  reset(): void {
    // Stateless relative to the signal controller's timeInState.
  }

  decide(context: ControllerContext): ControllerDecision {
    const isGreen =
      context.signalState === 'NS_GREEN' || context.signalState === 'EW_GREEN';

    if (!isGreen) {
      return {
        requestedAction: 'KEEP',
        appliedAction: 'KEEP',
        reason: `Fixed timer awaiting ${context.signalState.replace(/_/g, ' ')} clearance.`,
        overrideApplied: false,
        overrideReason: null,
        stateKey: context.stateKey,
      };
    }

    if (context.timeInState >= this.fixedGreenDuration - 1e-6) {
      return {
        requestedAction: 'SWITCH',
        appliedAction: 'SWITCH',
        reason: `Fixed timer reached ${this.fixedGreenDuration}s green duration; switching phase.`,
        overrideApplied: false,
        overrideReason: null,
        stateKey: context.stateKey,
      };
    }

    return {
      requestedAction: 'KEEP',
      appliedAction: 'KEEP',
      reason: `Fixed timer holding ${context.currentPhase} (${context.timeInState.toFixed(0)}/${this.fixedGreenDuration}s).`,
      overrideApplied: false,
      overrideReason: null,
      stateKey: context.stateKey,
    };
  }
}
