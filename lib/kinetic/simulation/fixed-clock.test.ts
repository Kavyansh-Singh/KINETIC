import { describe, expect, it } from "vitest";
import { FixedStepClock } from "./fixed-clock";
import { PLAYBACK_SPEEDS } from "./playback";

describe("fixed playback clock", () => {
  it("advances fixed simulation time at each speed, independent of display frames", () => {
    for (const speed of PLAYBACK_SPEEDS) {
      const clock = new FixedStepClock(0.05);
      let count = 0;
      for (let i = 0; i < 100; i++) clock.advance(0.01, speed, dt => { expect(dt).toBe(0.05); count++; return false; });
      expect(count).toBe(20 * speed);
    }
  });
  it("produces the same steps for uneven real-time ticks", () => {
    const clock = new FixedStepClock(0.05);
    let count = 0;
    for (const elapsed of [0.13, 0.17, 0.21, 0.24, 0.25]) clock.advance(elapsed, 2, () => { count++; return false; });
    expect(count).toBe(40);
  });
  it("caps catch-up and reports overload instead of enlarging timestep", () => {
    const clock = new FixedStepClock(0.01, 4);
    const result = clock.advance(20, 10, dt => { expect(dt).toBe(0.01); return false; });
    expect(result).toEqual({ steps: 4, limited: true, completed: false });
    expect(clock.advance(0, 1, () => false).steps).toBe(0);
  });
  it("clears fractional debt on reset and stops immediately at completion", () => {
    const clock = new FixedStepClock(0.1);
    clock.advance(0.09, 1, () => false);
    clock.clear();
    expect(clock.advance(0.02, 1, () => false).steps).toBe(0);
    expect(clock.advance(0.25, 10, () => true)).toEqual({ steps: 1, limited: false, completed: true });
    expect(clock.advance(0, 1, () => false).steps).toBe(0);
  });
});
