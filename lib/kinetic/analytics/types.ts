import type { Vector2 } from "../layout/types";

/** All density values use people per square metre. */
export interface DensityCell {
  readonly column: number;
  readonly row: number;
  /** Time-weighted mean over the sampled interval, including empty samples. */
  readonly meanPeoplePerSquareMeter: number;
  readonly peakPeoplePerSquareMeter: number;
}

export interface DensityHeatmap {
  readonly origin: Vector2;
  readonly cellSizeMeters: number;
  readonly columns: number;
  readonly rows: number;
  readonly sampleCount: number;
  /** Actual observed duration represented by the samples. */
  readonly sampledDurationSeconds: number;
  readonly cells: readonly DensityCell[];
}

export interface SimulationMetrics {
  readonly elapsedSeconds: number;
  readonly plannedPedestrianCount: number;
  readonly spawnedPedestrianCount: number;
  readonly activePedestrianCount: number;
  readonly arrivedPedestrianCount: number;
  readonly exitedPedestrianCount: number;
  /** Null until at least one pedestrian has completed its journey. */
  readonly meanTravelTimeSeconds: number | null;
  /** Null when no speed observations are available. */
  readonly meanSpeedMetersPerSecond: number | null;
  /** Null when no density observations are available. */
  readonly peakDensityPeoplePerSquareMeter: number | null;
  /** Exits per simulated second; null before time has elapsed. */
  readonly exitThroughputPeoplePerSecond: number | null;
  /** Null unless an evacuation run has evacuated its entire planned population. */
  readonly evacuationTimeSeconds: number | null;
}

export interface SimulationResult {
  readonly engineVersion: string;
  readonly outcome: "completed" | "duration-limit" | "cancelled";
  readonly metrics: SimulationMetrics;
  readonly heatmap: DensityHeatmap | null;
}
