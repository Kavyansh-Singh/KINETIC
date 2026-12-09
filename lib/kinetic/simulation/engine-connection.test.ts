import { describe, expect, it } from "vitest";
import { createVenue } from "../venue";
import { createProjectEngine, geometryFromVenue } from "./engine-connection";

describe("project engine adapter", () => {
  it("maps saved gate IDs, rates and obstacle geometry", () => {
    const venue = createVenue("festival");
    const geometry = geometryFromVenue(venue);
    expect(geometry.width).toBe(venue.widthMeters);
    expect(geometry.entrances[0].id).toBe("entry");
    expect(geometry.entrances[0].rate).toBe(.5);
    expect(geometry.exits[0].id).toBe("exit");
    expect(geometry.obstacles).toHaveLength(1);
  });
  it("advances a saved venue and resets without mutating old snapshots", () => {
    const engine = createProjectEngine(createVenue("festival"));
    const before = engine.readSnapshot();
    for (let i = 0; i < 100; i++) engine.step(engine.fixedStepSeconds);
    const after = engine.readSnapshot();
    expect(before.elapsedSeconds).toBe(0);
    expect(before.pedestrians).toHaveLength(0);
    expect(after.elapsedSeconds).toBeCloseTo(10);
    expect(after.pedestrians.length).toBeGreaterThan(0);
    expect(after.heatmap?.sampleCount).toBe(10);
    expect(after.queues?.[0].objectId).toBe("exit");
    engine.reset();
    expect(engine.readSnapshot()).toEqual(before);
  });
  it("reports missing gates rather than inventing agents", () => {
    expect(() => createProjectEngine(createVenue("blank"))).toThrow(/entrance and one exit/);
  });
});

describe("partially obstructed gates", () => {
  const base = createVenue("festival");
  it("finds a clear point inside a partially obstructed entry", () => {
    const entry = base.zones.find(z => z.kind === "entry")!;
    const wall = { ...entry, id: "wall-test", kind: "wall" as const, name: "Wall", position: { x: entry.position.x + 6, y: entry.position.y }, widthMeters: 3 };
    const geometry = geometryFromVenue({ ...base, zones: [...base.zones, wall] });
    const p = geometry.entrances[0].point;
    expect(p.x).toBeGreaterThan(entry.position.x);
    expect(p.x).toBeLessThan(entry.position.x + entry.widthMeters);
    expect(p.x < wall.position.x - .24 || p.x > wall.position.x + wall.widthMeters + .24).toBe(true);
  });
  it("names a fully blocked gate", () => {
    const entry = base.zones.find(z => z.kind === "entry")!;
    const wall = { ...entry, id: "wall-test", kind: "wall" as const, name: "Wall" };
    expect(() => geometryFromVenue({ ...base, zones: [...base.zones, wall] })).toThrow(/Entrance is blocked/);
  });
});
