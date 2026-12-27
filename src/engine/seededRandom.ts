/**
 * Deterministic Seeded Pseudo-Random Number Generator (Mulberry32).
 *
 * Ensures that traffic arrival schedules, Q-Learning exploration choices,
 * and tie-breaking are 100% reproducible given the same numeric seed.
 */
export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    // Normalize seed to a 32-bit unsigned integer
    this.state = (Math.floor(Number.isFinite(seed) ? seed : 42) >>> 0) || 1;
  }

  /** Returns a pseudo-random floating point number in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns a pseudo-random number in [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Returns a pseudo-random integer in [min, max] inclusive. */
  nextInt(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** Picks one item uniformly at random from a non-empty array. */
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }
}
