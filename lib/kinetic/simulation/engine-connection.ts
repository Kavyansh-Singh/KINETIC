import { Engine, defaults, DT, R, type VenueGeometry, type EngineCheckpoint, type RoutePolicy } from "../../../simulation/src/engine";
import type { Venue } from "../venue";
import type { Pedestrian } from "./types";
import type { DensityHeatmap } from "../analytics/types";
import type { PlaybackEngine, PlaybackSnapshot } from "./playback";

export const RUN_SECONDS = 300;
const SOLID = new Set(["wall", "stage", "food-stall", "washroom", "seating"]);
const MAX_CROWD = 350;

export function geometryFromVenue(venue: Venue): VenueGeometry {
  const obstacles = venue.zones.filter(z => SOLID.has(z.kind)).map(z => ({ x: z.position.x, y: z.position.y, w: z.widthMeters, h: z.heightMeters }));
  const gate = (z: Venue["zones"][number], rate: number) => {
    const centre = { x: z.position.x + z.widthMeters / 2, y: z.position.y + z.heightMeters / 2 };
    const clear = (p: { x: number; y: number }) => p.x >= R && p.x <= venue.widthMeters - R && p.y >= R && p.y <= venue.heightMeters - R &&
      !obstacles.some(o => p.x >= o.x - R && p.x <= o.x + o.w + R && p.y >= o.y - R && p.y <= o.y + o.h + R);
    // Prefer the centre; if partially overlapped, choose a clear point inside
    // the same gate rectangle. Never remove obstacles or teleport across walls.
    let point = centre;
    if (!clear(centre)) {
      const candidates = Array.from({ length: 81 }, (_, i) => ({
        x: z.position.x + ((i % 9 + .5) / 9) * z.widthMeters,
        y: z.position.y + ((Math.floor(i / 9) + .5) / 9) * z.heightMeters,
      })).filter(clear).sort((a,b) => Math.hypot(a.x-centre.x,a.y-centre.y)-Math.hypot(b.x-centre.x,b.y-centre.y));
      if (!candidates.length) throw Error(`${z.name} is blocked by a solid obstacle or venue edge. Move or resize this gate in Studio.`);
      point = candidates[0];
    }
    return { id: z.id, name: z.name, point, rate: rate / 60, capacity: z.capacity };
  };
  return {
    width: venue.widthMeters, height: venue.heightMeters, obstacles,
    entrances: venue.zones.filter(z => z.kind === "entry").map(z => gate(z, z.arrivalRatePerMinute)),
    exits: venue.zones.filter(z => z.kind === "exit").map(z => gate(z, z.serviceRatePerMinute)),
  };
}

/** Adapter for the shared deterministic simulation core; no fixture fallback. */
export interface ProjectPlaybackEngine extends PlaybackEngine {
  checkpoint(): EngineCheckpoint;
  setRoutePolicy(policy: RoutePolicy): void;
}
export function createProjectEngine(venue: Venue): ProjectPlaybackEngine {
  const geometry = geometryFromVenue(venue);
  const makeEngine = () => new Engine({ ...defaults, maxCrowd: MAX_CROWD }, geometry);
  let engine = makeEngine();
  const cellSize = Math.max(2, Math.ceil(Math.max(geometry.width, geometry.height) / 100));
  const columns = Math.ceil(geometry.width / cellSize), rows = Math.ceil(geometry.height / cellSize);
  let samples = 0;
  let heatmap: DensityHeatmap | null = null;
  let density = new Map<number, { sum: number; peak: number }>();
  let snapshot: PlaybackSnapshot;
  let prior = new Map<number, { x: number; y: number }>();

  function sampleDensity() {
    samples++;
    const counts = new Map<number, number>();
    for (const a of engine.agents) {
      const col = Math.min(columns - 1, Math.floor(a.p.x / cellSize));
      const row = Math.min(rows - 1, Math.floor(a.p.y / cellSize));
      const i = row * columns + col;
      counts.set(i, (counts.get(i) ?? 0) + 1);
    }
    for (const [i, count] of counts) {
      const col = i % columns, row = Math.floor(i / columns);
      const area = Math.min(cellSize, geometry.width - col * cellSize) * Math.min(cellSize, geometry.height - row * cellSize);
      const value = count / area;
      const cell = density.get(i) ?? { sum: 0, peak: 0 };
      cell.sum += value;
      cell.peak = Math.max(cell.peak, value);
      density.set(i, cell);
    }
    heatmap = { origin: { x: 0, y: 0 }, cellSizeMeters: cellSize, columns, rows, sampleCount: samples, sampledDurationSeconds: samples,
      cells: Array.from(density, ([i, v]) => ({ column: i % columns, row: Math.floor(i / columns), meanPeoplePerSquareMeter: v.sum / samples, peakPeoplePerSquareMeter: v.peak })) };
  }

  function publish() {
    const m = engine.metrics();
    const pedestrians: Pedestrian[] = engine.agents.map(a => {
      const prev = prior.get(a.id);
      return { id: String(a.id), position: { ...a.p }, velocity: prev ? { x: (a.p.x - prev.x) / DT, y: (a.p.y - prev.y) / DT } : { x: 0, y: 0 },
        radiusMeters: R, desiredSpeedMetersPerSecond: a.speed, targetObjectId: geometry.exits[a.gate].id, status: "active",
        spawnedAtSeconds: (a.spawnTick ?? 0) * DT, finishedAtSeconds: null };
    });
    snapshot = {
      elapsedSeconds: m.time, pedestrians,
      metrics: {
        elapsedSeconds: m.time, plannedPedestrianCount: Math.floor(RUN_SECONDS * geometry.entrances.reduce((sum, gate) => sum + gate.rate, 0)),
        spawnedPedestrianCount: m.arrivals, activePedestrianCount: m.occupancy, arrivedPedestrianCount: 0, exitedPedestrianCount: m.departures,
        meanTravelTimeSeconds: null, meanSpeedMetersPerSecond: m.occupancy ? m.averageSpeed : null,
        peakDensityPeoplePerSquareMeter: heatmap ? heatmap.cells.reduce((max, c) => Math.max(max, c.peakPeoplePerSquareMeter), 0) : null,
        exitThroughputPeoplePerSecond: m.time > 0 ? m.departures / m.time : null, evacuationTimeSeconds: null,
      },
      queues: geometry.exits.map((g, i) => ({ objectId: g.id, peopleCount: m.queues[i] })),
      heatmap,
      navigationPaths: engine.agents.slice(0, 200).map(a => ({ pedestrianId: String(a.id), points: [{ ...a.p }, ...a.path.slice(0, 255).map(p => ({ ...p }))] })),
      completed: engine.tick >= Math.round(RUN_SECONDS / DT),
    };
  }
  publish();
  return {
    fixedStepSeconds: DT,
    readSnapshot: () => snapshot,
    checkpoint: () => engine.checkpoint(),
    setRoutePolicy: policy => engine.setPolicy(policy),
    step(dt) {
      if (Math.abs(dt - DT) > 1e-9) throw Error("Unexpected simulation timestep");
      if (snapshot.completed) return;
      prior = new Map(engine.agents.map(a => [a.id, { ...a.p }]));
      engine.step();
      if (engine.tick % Math.round(1 / DT) === 0) sampleDensity();
      publish();
    },
    reset() {
      engine = makeEngine();
      prior = new Map(); density = new Map(); samples = 0; heatmap = null;
      publish();
    },
  };
}
