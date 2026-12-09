import { z } from "zod";
import { createVenue, venueSchema, type Project } from "./venue";

/** Existing database schema: one venue is one project in the UI. */
export const projectFields = "id,name,layout_json,updated_at,simulation_runs(count)";
const rowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  layout_json: z.unknown(),
  updated_at: z.string(),
  simulation_runs: z.array(z.object({ count: z.number().int().nonnegative() })),
});

export function mapProject(value: unknown): Project {
  const row = rowSchema.parse(value);
  const layout = venueSchema.safeParse(row.layout_json);
  return {
    id: row.id,
    name: row.name,
    venue: layout.success ? layout.data : createVenue("blank"),
    layoutIssue: layout.success ? undefined : "This venue has an unsupported or uninitialized layout. Its stored data has not been changed.",
    updatedAt: row.updated_at,
    simulationCount: row.simulation_runs[0]?.count ?? 0,
  };
}

/** Explicitly advance the optimistic-lock version even without a DB trigger. */
export function nextUpdatedAt(previous: string): string {
  const timestamp = Date.parse(previous);
  if (!Number.isFinite(timestamp)) throw new Error("Invalid venue version");
  return new Date(Math.max(Date.now(), timestamp + 1)).toISOString();
}
