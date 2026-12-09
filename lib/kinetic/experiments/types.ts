import type { SimulationResult } from "../analytics/types";
import type { VenueLayout } from "../layout/types";
import type { SimulationConfig } from "../simulation/types";

/** JSON-compatible snapshot; editing the source layout must not change a saved run. */
export interface ExperimentSnapshot {
  readonly layout: VenueLayout;
  readonly config: SimulationConfig;
  readonly result: SimulationResult | null;
}

export interface SavedExperiment {
  readonly schemaVersion: 1;
  readonly id: string;
  /** Supabase auth user ID, established by the server, never trusted from client input. */
  readonly ownerId: string;
  readonly name: string;
  readonly description: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly snapshot: ExperimentSnapshot;
  readonly visibility: "private" | "unlisted";
}

/** Client-supplied content excludes owner, ID, timestamps and visibility. */
export interface SaveExperimentInput {
  readonly name: string;
  readonly description: string;
  readonly snapshot: ExperimentSnapshot;
}

/** Future public read model deliberately excludes owner ID and private metadata. */
export interface SharedExperiment {
  readonly name: string;
  readonly description: string;
  readonly snapshot: ExperimentSnapshot;
}
