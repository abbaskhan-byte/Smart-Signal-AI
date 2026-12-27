import type { Phase, QueueCategory, QueueLengths } from '../types/index';

export const QUEUE_CATEGORIES: readonly QueueCategory[] = ['LOW', 'MEDIUM', 'HIGH'];
export const PHASES: readonly Phase[] = ['NS', 'EW'];
export const TOTAL_DISCRETE_STATES = 3 * 3 * 3 * 3 * 2; // 162 states

/**
 * Discretizes a continuous queue count into three buckets:
 * - LOW:    0–2 vehicles
 * - MEDIUM: 3–6 vehicles
 * - HIGH:   7 or more vehicles
 *
 * Discretization keeps the tabular Q-Table compact (162 states) so a
 * university-scale browser training run can meaningfully explore states.
 */
export function categorizeQueue(count: number): QueueCategory {
  if (count <= 2) return 'LOW';
  if (count <= 6) return 'MEDIUM';
  return 'HIGH';
}

/**
 * Encodes traffic queues and current green phase into a deterministic state key.
 * Example: N:LOW|S:MEDIUM|E:HIGH|W:LOW|P:NS
 */
export function encodeState(queues: QueueLengths, currentPhase: Phase): string {
  const n = categorizeQueue(queues.N);
  const s = categorizeQueue(queues.S);
  const e = categorizeQueue(queues.E);
  const w = categorizeQueue(queues.W);
  return `N:${n}|S:${s}|E:${e}|W:${w}|P:${currentPhase}`;
}

export interface DecodedState {
  N: QueueCategory;
  S: QueueCategory;
  E: QueueCategory;
  W: QueueCategory;
  P: Phase;
}

/** Parses a deterministic state key back into structured fields. */
export function decodeState(key: string): DecodedState | null {
  const match = /^N:(LOW|MEDIUM|HIGH)\|S:(LOW|MEDIUM|HIGH)\|E:(LOW|MEDIUM|HIGH)\|W:(LOW|MEDIUM|HIGH)\|P:(NS|EW)$/.exec(
    key
  );
  if (!match) return null;
  return {
    N: match[1] as QueueCategory,
    S: match[2] as QueueCategory,
    E: match[3] as QueueCategory,
    W: match[4] as QueueCategory,
    P: match[5] as Phase,
  };
}

/** Enumerates all 162 possible discrete state keys in a stable order. */
export function getAllStateKeys(): string[] {
  const keys: string[] = [];
  for (const n of QUEUE_CATEGORIES) {
    for (const s of QUEUE_CATEGORIES) {
      for (const e of QUEUE_CATEGORIES) {
        for (const w of QUEUE_CATEGORIES) {
          for (const p of PHASES) {
            keys.push(`N:${n}|S:${s}|E:${e}|W:${w}|P:${p}`);
          }
        }
      }
    }
  }
  return keys;
}

/**
 * Generates a deterministic plain-English description of a state entry
 * strictly from its queue categories, active phase, and recorded Q-values.
 * Does NOT claim hidden causal reasoning beyond those recorded values.
 */
export function describeStateEntry(
  stateKey: string,
  qKeep: number,
  qSwitch: number,
  visits: number
): string {
  const decoded = decodeState(stateKey);
  if (!decoded) return 'Invalid state key format.';

  const phaseLabel = decoded.P === 'NS' ? 'North–South' : 'East–West';
  const otherLabel = decoded.P === 'NS' ? 'East–West' : 'North–South';
  const activeHigh =
    decoded.P === 'NS'
      ? [decoded.N, decoded.S]
      : [decoded.E, decoded.W];
  const waitingHigh =
    decoded.P === 'NS'
      ? [decoded.E, decoded.W]
      : [decoded.N, decoded.S];

  const summarizePair = (a: QueueCategory, b: QueueCategory) => {
    if (a === b) return `${a.toLowerCase()} on both approaches`;
    return `${a.toLowerCase()} and ${b.toLowerCase()}`;
  };

  if (visits === 0) {
    return `Current green phase is ${phaseLabel}. This state has not been visited during training, so both Q-values remain at 0.000.`;
  }

  const diff = qSwitch - qKeep;
  const preferenceText =
    Math.abs(diff) < 1e-6
      ? 'Both actions currently have equal Q-values, so tie-breaking selects reproducibly.'
      : qSwitch > qKeep
        ? `The learned Q-values favor requesting SWITCH to ${otherLabel} (advantage +${diff.toFixed(3)} over KEEP).`
        : `The learned Q-values favor requesting KEEP on ${phaseLabel} (advantage +${(-diff).toFixed(3)} over SWITCH).`;

  return `${phaseLabel} queues are ${summarizePair(activeHigh[0], activeHigh[1])}, while ${otherLabel} waiting queues are ${summarizePair(waitingHigh[0], waitingHigh[1])}. Observed ${visits} time${visits === 1 ? '' : 's'}. ${preferenceText}`;
}
