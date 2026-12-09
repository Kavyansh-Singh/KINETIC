import { describe, expect, it } from "vitest";
import { createRendererFixture } from "./renderer-fixture";

describe("scripted renderer fixture", () => {
  it("computes counts, queue lengths, density and throughput from fixture records", () => {
    const engine = createRendererFixture();
    let sawQueue = false;
    while (!engine.readSnapshot().completed) {
      engine.step(engine.fixedStepSeconds);
      const frame = engine.readSnapshot();
      expect(frame.metrics?.activePedestrianCount).toBe(frame.pedestrians.length);
      expect(frame.metrics?.spawnedPedestrianCount).toBe(frame.pedestrians.length + frame.metrics!.exitedPedestrianCount);
      const queued = frame.queues![0].peopleCount;
      expect(queued).toBe(frame.pedestrians.filter(p => p.velocity.x === 0).length);
      sawQueue ||= queued > 0;
    }
    const final = engine.readSnapshot();
    expect(sawQueue).toBe(true);
    expect(final.metrics?.exitedPedestrianCount).toBe(48);
    expect(final.metrics?.exitThroughputPeoplePerSecond).toBeCloseTo(48 / 42);
    expect(final.heatmap?.sampleCount).toBe(84);
    expect(final.heatmap?.cells.length).toBeGreaterThan(0);
    engine.reset();
    expect(engine.readSnapshot().elapsedSeconds).toBe(0);
    expect(engine.readSnapshot().completed).toBe(false);
    expect(engine.readSnapshot().heatmap).toBeNull();
  });
  it("returns stable snapshots between steps", () => {
    const engine = createRendererFixture();
    expect(engine.readSnapshot()).toBe(engine.readSnapshot());
    const previous = engine.readSnapshot();
    engine.step(engine.fixedStepSeconds);
    expect(engine.readSnapshot()).not.toBe(previous);
    expect(previous.elapsedSeconds).toBe(0);
  });
});
