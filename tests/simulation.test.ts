import { describe, expect, it } from "vitest";
import { DT, Engine, defaults, segment, valid } from "../lib/simulation/engine";

function run(engine: Engine, ticks: number) {
  for (let i = 0; i < ticks; i++) engine.step();
  return engine;
}

describe("deterministic pedestrian simulation", () => {
  it("conserves pedestrians and respects obstacle and gate capacity constraints", () => {
    const engine = new Engine();
    for (let i = 0; i < 1800; i++) {
      engine.step();
      expect(engine.arrivals).toBe(engine.departures + engine.agents.length);
      expect(engine.agents.every(a => valid(a.p))).toBe(true);
      expect(engine.metrics().zones.reduce((total, z) => total + z.occupancy, 0)).toBe(engine.agents.length);
      for (let g = 0; g < 2; g++) {
        expect(engine.gateDepartures[g]).toBeLessThanOrEqual(
          Math.floor(engine.tick * DT * engine.config.gateRates[g] + 1e-8)
        );
      }
    }
    expect(engine.departures).toBeGreaterThan(0);
  });
  it("reproduces identical agent states using the same seed", () => {
    expect(run(new Engine(), 1000).agents).toEqual(run(new Engine(), 1000).agents);
  });
  it("grows the exit queues when both gates are closed", () => {
    const engine = new Engine({ ...defaults, gateRates: [0, 0] });
    run(engine, 900);
    const initial = engine.queues.flat().length;
    run(engine, 900);
    expect(engine.queues.flat().length).toBeGreaterThan(initial);
    expect(engine.departures).toBe(0);
  });
  it("blocks a swept path through stage obstacles", () => {
    expect(segment({ x: 20, y: 15 }, { x: 36, y: 15 })).toBe(false);
  });
});
