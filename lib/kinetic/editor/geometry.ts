import type { QuarterTurn, Venue, Zone } from "../venue";

export const GRID_METERS = 0.5;
export const MIN_SIZE_METERS = 0.5;
const finite = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export function snap(value: number) {
  return Math.round(value / GRID_METERS) * GRID_METERS;
}

/** Clamp footprint to the venue. Near a non-grid boundary, containment wins. */
export function fitZone(zone: Zone, venue: Pick<Venue, "widthMeters" | "heightMeters">): Zone {
  const widthMeters = clamp(snap(finite(zone.widthMeters, MIN_SIZE_METERS)), Math.min(MIN_SIZE_METERS, venue.widthMeters), venue.widthMeters);
  const heightMeters = clamp(snap(finite(zone.heightMeters, MIN_SIZE_METERS)), Math.min(MIN_SIZE_METERS, venue.heightMeters), venue.heightMeters);
  return {
    ...zone, widthMeters, heightMeters,
    position: {
      x: clamp(snap(finite(zone.position.x, 0)), 0, Math.max(0, venue.widthMeters - widthMeters)),
      y: clamp(snap(finite(zone.position.y, 0)), 0, Math.max(0, venue.heightMeters - heightMeters)),
    },
  };
}

/** Resize from the top-left corner without moving that corner. */
export function resizeZone(zone: Zone, width: number, height: number, venue: Venue): Zone {
  const maxWidth = venue.widthMeters - zone.position.x;
  const maxHeight = venue.heightMeters - zone.position.y;
  return {
    ...zone,
    widthMeters: clamp(snap(finite(width, zone.widthMeters)), Math.min(MIN_SIZE_METERS, maxWidth), maxWidth),
    heightMeters: clamp(snap(finite(height, zone.heightMeters)), Math.min(MIN_SIZE_METERS, maxHeight), maxHeight),
  };
}

/** Width and height are world-aligned footprint dimensions, not local axes. */
export function rotateZone(zone: Zone, rotationDegrees: QuarterTurn, venue: Venue): Zone {
  if (zone.rotationDegrees === rotationDegrees) return zone;
  const swap = Math.abs(rotationDegrees - zone.rotationDegrees) % 180 === 90;
  const widthMeters = swap ? zone.heightMeters : zone.widthMeters;
  const heightMeters = swap ? zone.widthMeters : zone.heightMeters;
  // Refuse a rotation that cannot fit at any position without shrinking the object.
  if (widthMeters > venue.widthMeters || heightMeters > venue.heightMeters) return zone;
  return {
    ...zone, rotationDegrees, widthMeters, heightMeters,
    position: {
      x: clamp(snap(zone.position.x + (zone.widthMeters - widthMeters) / 2), 0, venue.widthMeters - widthMeters),
      y: clamp(snap(zone.position.y + (zone.heightMeters - heightMeters) / 2), 0, venue.heightMeters - heightMeters),
    },
  };
}

export function moveZone(zone: Zone, x: number, y: number, venue: Venue): Zone {
  return {
    ...zone,
    position: {
      x: clamp(snap(finite(x, zone.position.x)), 0, Math.max(0, venue.widthMeters - zone.widthMeters)),
      y: clamp(snap(finite(y, zone.position.y)), 0, Math.max(0, venue.heightMeters - zone.heightMeters)),
    },
  };
}
