import { describe, expect, it } from "vitest";
import { createVenue, venueSchema } from "../venue";
import { createEditorStore } from "./store";
import { GRID_METERS } from "./geometry";

function setup(template: "blank" | "festival" = "blank") {
  let n = 0;
  return createEditorStore(createVenue(template), () => "test-" + ++n);
}
describe("studio editor", () => {
  it("adds all seven object types with valid simulation properties", () => {
    const s = setup();
    for (const kind of ["stage", "food-stall", "entry", "exit", "wall", "seating", "washroom"] as const) s.getState().add(kind);
    expect(s.getState().venue.zones).toHaveLength(7);
    expect(venueSchema.safeParse(s.getState().venue).success).toBe(true);
    expect(s.getState().venue.zones.find(z => z.kind === "wall")?.capacity).toBe(0);
  });
  it("snaps and constrains movement, resizing and quarter turns", () => {
    const s = setup();
    s.getState().add("wall");
    const id = s.getState().selectedId!;
    s.getState().move(id, 12.24, -5);
    expect(s.getState().venue.zones[0].position).toEqual({ x: 12, y: 0 });
    s.getState().resize(id, 11.7, 1.2);
    expect(s.getState().venue.zones[0].widthMeters % GRID_METERS).toBe(0);
    const before = s.getState().venue.zones[0];
    s.getState().rotate(id, 90);
    const after = s.getState().venue.zones[0];
    expect(after.widthMeters).toBe(before.heightMeters);
    expect(after.heightMeters).toBe(before.widthMeters);
    s.getState().move(id, 999, 999);
    const moved = s.getState().venue.zones[0];
    expect(moved.position.x + moved.widthMeters).toBe(100);
    expect(moved.position.y + moved.heightMeters).toBe(70);
  });
  it("keeps legacy template zones and restores connections on undo", () => {
    const s = setup("festival");
    const before = s.getState().venue;
    s.getState().remove("walk");
    expect(s.getState().venue.connections).toHaveLength(0);
    s.getState().undo();
    expect(s.getState().venue).toEqual(before);
    s.getState().redo();
    expect(s.getState().venue.zones.some(z => z.id === "walk")).toBe(false);
  });
  it("duplicates independently and clears redo after new edits", () => {
    const s = setup();
    s.getState().add("stage");
    const id = s.getState().selectedId!;
    s.getState().duplicate(id);
    const copy = s.getState().selectedId!;
    expect(copy).not.toBe(id);
    s.getState().updateProperties(copy, { capacity: 99 });
    expect(s.getState().venue.zones[0].capacity).not.toBe(99);
    s.getState().undo();
    s.getState().move(copy, 1, 1);
    expect(s.getState().future).toHaveLength(0);
  });
  it("hydrates legacy JSON without discarding topology", () => {
    const venue = createVenue("festival");
    const legacy = { ...venue, zones: venue.zones.map(({ id, name, kind, position, widthMeters, heightMeters, capacity }) => ({ id, name, kind, position, widthMeters, heightMeters, capacity })) };
    const parsed = venueSchema.parse(legacy);
    expect(parsed.connections).toEqual(venue.connections);
    expect(parsed.zones.every(z => z.rotationDegrees === 0 && Number.isFinite(z.serviceRatePerMinute))).toBe(true);
  });
});
