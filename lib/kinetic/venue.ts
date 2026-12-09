import { z } from "zod";
import type { Vector2 } from "./layout/types";
import type { Pedestrian } from "./simulation/types";

const point = z.object({ x: z.number(), y: z.number() });
const positive = z.number().positive();
export const zoneKindSchema = z.enum(["entry", "exit", "stage", "walkway", "amenity", "assembly", "food-stall", "wall", "seating", "washroom"]);
export type ZoneKind = z.infer<typeof zoneKindSchema>;
export const rotationSchema = z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]);
export type QuarterTurn = z.infer<typeof rotationSchema>;

/** Illustrative, editable parameters; not verified venue throughput or capacity. */
export const objectDefaults: Record<ZoneKind, { name: string; widthMeters: number; heightMeters: number; capacity: number; serviceRatePerMinute: number; arrivalRatePerMinute: number; attractionWeight: number; dwellTimeSeconds: number }> = {
  stage: { name: "Stage", widthMeters: 12, heightMeters: 8, capacity: 150, serviceRatePerMinute: 0, arrivalRatePerMinute: 0, attractionWeight: 5, dwellTimeSeconds: 300 },
  "food-stall": { name: "Food stall", widthMeters: 5, heightMeters: 4, capacity: 15, serviceRatePerMinute: 6, arrivalRatePerMinute: 0, attractionWeight: 2, dwellTimeSeconds: 120 },
  entry: { name: "Entry gate", widthMeters: 4, heightMeters: 3, capacity: 20, serviceRatePerMinute: 60, arrivalRatePerMinute: 30, attractionWeight: 0, dwellTimeSeconds: 0 },
  exit: { name: "Exit gate", widthMeters: 4, heightMeters: 3, capacity: 20, serviceRatePerMinute: 60, arrivalRatePerMinute: 0, attractionWeight: 0, dwellTimeSeconds: 0 },
  wall: { name: "Wall", widthMeters: 10, heightMeters: 0.5, capacity: 0, serviceRatePerMinute: 0, arrivalRatePerMinute: 0, attractionWeight: 0, dwellTimeSeconds: 0 },
  seating: { name: "Seating", widthMeters: 8, heightMeters: 5, capacity: 40, serviceRatePerMinute: 0, arrivalRatePerMinute: 0, attractionWeight: 2, dwellTimeSeconds: 180 },
  washroom: { name: "Washroom", widthMeters: 5, heightMeters: 4, capacity: 10, serviceRatePerMinute: 4, arrivalRatePerMinute: 0, attractionWeight: 1, dwellTimeSeconds: 90 },
  walkway: { name: "Walkway", widthMeters: 10, heightMeters: 5, capacity: 100, serviceRatePerMinute: 0, arrivalRatePerMinute: 0, attractionWeight: 0, dwellTimeSeconds: 0 },
  amenity: { name: "Amenity", widthMeters: 6, heightMeters: 4, capacity: 20, serviceRatePerMinute: 6, arrivalRatePerMinute: 0, attractionWeight: 2, dwellTimeSeconds: 120 },
  assembly: { name: "Assembly", widthMeters: 10, heightMeters: 10, capacity: 100, serviceRatePerMinute: 0, arrivalRatePerMinute: 0, attractionWeight: 1, dwellTimeSeconds: 60 },
};

export const zoneSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: zoneKindSchema,
  /** Top-left of the axis-aligned footprint; quarter turns swap width and height. */
  position: point,
  widthMeters: positive,
  heightMeters: positive,
  capacity: z.number().int().nonnegative(),
  rotationDegrees: rotationSchema.default(0),
  serviceRatePerMinute: z.number().nonnegative().optional(),
  arrivalRatePerMinute: z.number().nonnegative().optional(),
  attractionWeight: z.number().nonnegative().optional(),
  dwellTimeSeconds: z.number().nonnegative().optional(),
}).transform(zone => {
  const defaults = objectDefaults[zone.kind];
  return {
    ...zone,
    serviceRatePerMinute: zone.serviceRatePerMinute ?? defaults.serviceRatePerMinute,
    arrivalRatePerMinute: zone.arrivalRatePerMinute ?? defaults.arrivalRatePerMinute,
    attractionWeight: zone.attractionWeight ?? defaults.attractionWeight,
    dwellTimeSeconds: zone.dwellTimeSeconds ?? defaults.dwellTimeSeconds,
  };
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
  zones: z.array(zoneSchema).max(1000),
  connections: z.array(connectionSchema).max(4000),
}).superRefine((venue, ctx) => {
  const ids = new Set(venue.zones.map(zone => zone.id));
  if (new Set(venue.connections.map(edge => edge.id)).size !== venue.connections.length) ctx.addIssue({ code: "custom", message: "Duplicate connection IDs" });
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
  /** When present, the fallback layout must not be edited or rendered as stored data. */
  layoutIssue?: string;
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
