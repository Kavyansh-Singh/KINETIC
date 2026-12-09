import type { PlaybackSpeed } from "./playback";

export interface TickResult {
  steps: number;
  limited: boolean;
  completed: boolean;
}

/** Consumes real elapsed seconds; never changes the engine's timestep.
 * Bounded work per tick prevents a spiral of death. Excess wall-clock debt is
 * discarded, not simulated by skipping steps. At overload playback slows down.
 */
export class FixedStepClock {
  private debt = 0;
  constructor(readonly dt: number, readonly maxSteps = 48, readonly maxWallGap = 0.25) {
    if (!Number.isFinite(dt) || dt <= 0 || !Number.isInteger(maxSteps) || maxSteps < 1 ||
        !Number.isFinite(maxWallGap) || maxWallGap <= 0) throw new Error("Invalid fixed-step clock");
  }
  clear() { this.debt = 0; }
  advance(wallSeconds: number, speed: PlaybackSpeed, step: (dt: number) => boolean): TickResult {
    if (!Number.isFinite(wallSeconds) || wallSeconds < 0) return { steps: 0, limited: false, completed: false };
    this.debt += Math.min(wallSeconds, this.maxWallGap) * speed;
    let steps = 0;
    let limited = wallSeconds > this.maxWallGap;
    while (this.debt + this.dt * 1e-9 >= this.dt && steps < this.maxSteps) {
      this.debt = Math.max(0, this.debt - this.dt);
      steps++;
      if (step(this.dt)) {
        this.clear();
        return { steps, limited, completed: true };
      }
    }
    if (this.debt >= this.dt) {
      this.debt %= this.dt;
      limited = true;
    }
    return { steps, limited, completed: false };
  }
}
