import type { PlaybackEngine, PlaybackSnapshot } from "./playback";
import type { DensityHeatmap } from "../analytics/types";
import type { Pedestrian } from "./types";

/** SCRIPTED RENDERER TEST FIXTURE ONLY. No routing, collisions, service model,
 * calibration or predictive value. Metrics are calculated from fixture records.
 */
const DT = 0.05;
const COUNT = 48;
const DURATION = 42;
const CELL = 5;
const COLS = 20;
const ROWS = 14;

export function createRendererFixture(): PlaybackEngine {
  let tick = 0;
  let totalSamples = 0;
  const sums = new Float64Array(COLS * ROWS);
  const peaks = new Float64Array(COLS * ROWS);
  let heatmap: DensityHeatmap | null = null;
  let snapshot: PlaybackSnapshot;
  function makeSnapshot() {
    const t = tick * DT;
    const pedestrians: Pedestrian[] = [];
    let exited = 0, queued = 0, totalTravel = 0, speedSum = 0;
    const paths = [];
    const occupancy = new Uint16Array(COLS * ROWS);
    for (let i = 0; i < COUNT; i++) {
      const born = i * 0.2;
      if (born > t) continue;
      const age = t - born;
      const y = 31 + (i % 8) * 0.9;
      const wait = 3 + (i % 4);
      const exitAt = 20 + wait;
      if (age >= exitAt) { exited++; totalTravel += exitAt; continue; }
      // A deliberately scripted line, hold, then line; not a pedestrian model.
      const x = age < 10 ? 10 + age * 3.9 : age < 10 + wait ? 49 : 49 + (age - 10 - wait) * 4.1;
      const vx = age < 10 ? 3.9 : age < 10 + wait ? 0 : 4.1;
      if (vx === 0) queued++;
      speedSum += vx;
      const id = "fixture-" + i;
      pedestrians.push({ id, position: { x, y }, velocity: { x: vx, y: 0 }, radiusMeters: 0.28,
        desiredSpeedMetersPerSecond: 1.4, targetObjectId: "exit", status: "active", spawnedAtSeconds: born, finishedAtSeconds: null });
      paths.push({ pedestrianId: id, points: [{ x, y }, { x: 90, y }] });
      occupancy[Math.floor(y / CELL) * COLS + Math.floor(x / CELL)]++;
    }
    if (tick > 0 && tick % 10 === 0) {
      totalSamples++;
      const cells = [];
      for (let i = 0; i < occupancy.length; i++) {
        const density = occupancy[i] / (CELL * CELL);
        sums[i] += density;
        peaks[i] = Math.max(peaks[i], density);
        if (peaks[i] > 0) cells.push({ column: i % COLS, row: Math.floor(i / COLS), meanPeoplePerSquareMeter: sums[i] / totalSamples, peakPeoplePerSquareMeter: peaks[i] });
      }
      heatmap = { origin: { x: 0, y: 0 }, cellSizeMeters: CELL, columns: COLS, rows: ROWS, sampleCount: totalSamples, sampledDurationSeconds: totalSamples * 0.5, cells };
    }
    const active = pedestrians.length;
    snapshot = { elapsedSeconds: t, pedestrians, queues: [{ objectId: "walk", peopleCount: queued }], heatmap, navigationPaths: paths,
      completed: t >= DURATION,
      metrics: { elapsedSeconds: t, plannedPedestrianCount: COUNT, spawnedPedestrianCount: active + exited,
        activePedestrianCount: active, arrivedPedestrianCount: 0, exitedPedestrianCount: exited,
        meanTravelTimeSeconds: exited ? totalTravel / exited : null, meanSpeedMetersPerSecond: active ? speedSum / active : null,
        peakDensityPeoplePerSquareMeter: heatmap ? Math.max(0, ...peaks) : null,
        exitThroughputPeoplePerSecond: t > 0 ? exited / t : null, evacuationTimeSeconds: null },
    };
  }
  function reset() { tick = 0; totalSamples = 0; sums.fill(0); peaks.fill(0); heatmap = null; makeSnapshot(); }
  reset();
  return { fixedStepSeconds: DT, readSnapshot: () => snapshot, reset,
    step(dt) { if (Math.abs(dt - DT) > 1e-9) throw new Error("Fixture requires fixed timestep"); if (!snapshot.completed) { tick++; makeSnapshot(); } },
  };
}
