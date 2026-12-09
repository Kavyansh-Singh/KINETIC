import type { Vector2 } from "../layout/types";

export type SimulationMode = "evacuation" | "flow";
export type PedestrianStatus = "active" | "arrived" | "exited";

/** A pedestrian after spawning; never a persisted layout object. */
export interface Pedestrian {
  readonly id: string;
  readonly position: Vector2;
  /** Metres per second, in world-space axes. */
  readonly velocity: Vector2;
  readonly radiusMeters: number;
  readonly desiredSpeedMetersPerSecond: number;
  readonly targetObjectId: string | null;
  readonly status: PedestrianStatus;
  readonly spawnedAtSeconds: number;
  /** Set when reaching a destination or leaving through an exit. */
  readonly finishedAtSeconds: number | null;
}

export interface SpawnPlan {
  /** References an entrance or spawn-zone in the layout. */
  readonly sourceObjectId: string;
  readonly count: number;
  readonly startAtSeconds: number;
  /** Zero denotes simultaneous spawning. */
  readonly intervalSeconds: number;
  /** References an exit or destination, or null for automatic selection. */
  readonly targetObjectId: string | null;
}

export interface SimulationConfig {
  readonly schemaVersion: 1;
  readonly mode: SimulationMode;
  /** Integer seed for reproducible runs with the same engine version. */
  readonly seed: number;
  readonly durationSeconds: number;
  readonly timeStepSeconds: number;
  readonly spawnPlans: readonly SpawnPlan[];
  readonly pedestrian: {
    readonly radiusMeters: number;
    readonly minDesiredSpeedMetersPerSecond: number;
    readonly maxDesiredSpeedMetersPerSecond: number;
  };
  readonly heatmap: {
    readonly cellSizeMeters: number;
    readonly sampleIntervalSeconds: number;
  };
}

/** Runtime state exposed to the renderer; not an engine implementation. */
export interface SimulationFrame {
  readonly elapsedSeconds: number;
  readonly pedestrians: readonly Pedestrian[];
}

export type SimulationStatus = "idle" | "running" | "paused" | "completed" | "cancelled";
