import type { SimulationFrame } from "./types";
import type { DensityHeatmap, SimulationMetrics } from "../analytics/types";
import type { Vector2 } from "../layout/types";

export const PLAYBACK_SPEEDS = [1, 2, 5, 10] as const;
export type PlaybackSpeed = typeof PLAYBACK_SPEEDS[number];

export interface QueueMetric {
  readonly objectId: string;
  readonly peopleCount: number;
}

export interface NavigationPath {
  readonly pedestrianId: string;
  readonly points: readonly Vector2[];
}

/** A coherent engine snapshot. Values are world metres and simulated seconds.
 * Keep arrays/heatmap immutable until replaced; return a stable snapshot between steps.
 * null means unavailable, not zero; [] means a measured empty set.
 */
export interface PlaybackSnapshot extends SimulationFrame {
  readonly metrics: SimulationMetrics | null;
  readonly queues: readonly QueueMetric[] | null;
  readonly heatmap: DensityHeatmap | null;
  readonly navigationPaths: readonly NavigationPath[] | null;
  readonly completed: boolean;
}

/** Engine owns agent movement, queues, density and metrics, never the renderer.
 * A worker implementation can expose the same snapshot/command surface via an adapter.
 * Synchronous step advances exactly one fixed simulated timestep.
 */
export interface PlaybackEngine {
  readonly fixedStepSeconds: number;
  readSnapshot(): PlaybackSnapshot;
  step(fixedStepSeconds: number): void;
  reset(): void;
}
