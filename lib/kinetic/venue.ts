import { z } from "zod";
import type { Vector2 } from "./layout/types";
import type { Pedestrian } from "./simulation/types";

const point = z.object({ x: z.number(), y: z.number() });
const positive = z.number().positive();
export const zoneSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["entry", "exit", "stage", "walkway", "amenity", "assembly"]),
  position: point,
  widthMeters: positive,
  heightMeters: positive,
  capacity: z.number().int().nonnegative(),
});
export const connectionSchema = z.object({
  id: z.string().min(1),
  fromZoneId: z.string(),
  toZoneId: z.string(),
  widthMeters: positive,
  bidirectional: z.boolean(),
});
export const venueSchema = z.object({
  schemaVersion: z.literal(1),
  widthMeters: positive,
  heightMeters: positive,
  zones: z.array(zoneSchema),
  connections: z.array(connectionSchema),
}).superRefine((venue, ctx) => {
  const ids = new Set(venue.zones.map(zone => zone.id));
  if (ids.size !== venue.zones.length) ctx.addIssue({ code: "custom", message: "Duplicate zone IDs" });
  for (const zone of venue.zones) {
    if (zone.position.x < 0 || zone.position.y < 0 ||
      zone.position.x + zone.widthMeters > venue.widthMeters ||
      zone.position.y + zone.heightMeters > venue.heightMeters) {
      ctx.addIssue({ code: "custom", message: "Zone outside venue bounds" });
    }
  }
  for (const edge of venue.connections) {
    if (!ids.has(edge.fromZoneId) || !ids.has(edge.toZoneId) || edge.fromZoneId === edge.toZoneId) {
      ctx.addIssue({ code: "custom", message: "Invalid zone connection" });
    }
  }
});

export type Zone = z.infer<typeof zoneSchema>;
export type Connection = z.infer<typeof connectionSchema>;
/** Topology in metres; detailed obstacle geometry uses the existing VenueLayout contract. */
export type Venue = z.infer<typeof venueSchema>;

export interface Agent extends Pedestrian {
  zoneId: string | null;
  destination: Vector2 | null;
}
export interface Telemetry {
  source: "simulation" | "camera" | "sample";
  recordedAt: string;
  zoneId: string;
  peopleCount: number;
  densityPeoplePerSquareMeter: number;
  meanSpeedMetersPerSecond: number | null;
}
export interface Prediction {
  source: "model";
  modelVersion: string;
  generatedAt: string;
  targetAt: string;
  zoneId: string;
  predictedDensityPeoplePerSquareMeter: number;
  uncertaintyInterval: { lower: number; upper: number } | null;
}
export interface Intervention {
  id: string;
  zoneId: string;
  kind: "reroute" | "meter-entry" | "open-exit";
  status: "proposed" | "approved" | "rejected" | "applied";
  reason: string;
  createdAt: string;
}
export interface Project {
  id: string;
  name: string;
  venue: Venue;
  updatedAt: string;
  simulationCount: number;
}
export type Template = "blank" | "festival";
export function createVenue(template: Template): Venue {
  const base: Venue = { schemaVersion: 1, widthMeters: 100, heightMeters: 70, zones: [], connections: [] };
  if (template === "blank") return base;
  return venueSchema.parse({
    ...base,
    zones: [
      { id: "entry", name: "Entrance", kind: "entry", position: { x: 5, y: 28 }, widthMeters: 15, heightMeters: 14, capacity: 100 },
      { id: "walk", name: "Main concourse", kind: "walkway", position: { x: 24, y: 25 }, widthMeters: 50, heightMeters: 20, capacity: 600 },
      { id: "stage", name: "Main stage", kind: "stage", position: { x: 35, y: 5 }, widthMeters: 36, heightMeters: 15, capacity: 400 },
      { id: "food", name: "Food court", kind: "amenity", position: { x: 32, y: 50 }, widthMeters: 32, heightMeters: 15, capacity: 150 },
      { id: "exit", name: "Exit", kind: "exit", position: { x: 80, y: 28 }, widthMeters: 15, heightMeters: 14, capacity: 100 },
    ],
    connections: ["entry", "stage", "food", "exit"].map(id => ({
      id: "walk-" + id, fromZoneId: "walk", toZoneId: id, widthMeters: 5, bidirectional: true,
    })),
  });
}
