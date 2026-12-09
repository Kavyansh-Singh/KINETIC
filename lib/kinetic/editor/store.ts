import { createStore } from "zustand/vanilla";
import { objectDefaults, venueSchema, type QuarterTurn, type Venue, type Zone, type ZoneKind } from "../venue";
import { fitZone, moveZone, resizeZone, rotateZone } from "./geometry";

export type ObjectProperties = Pick<Zone, "name" | "capacity" | "serviceRatePerMinute" | "arrivalRatePerMinute" | "attractionWeight" | "dwellTimeSeconds">;
interface Snapshot { venue: Venue; selectedId: string | null }
export interface EditorState extends Snapshot {
  past: Snapshot[];
  future: Snapshot[];
  select: (id: string | null) => void;
  add: (kind: ZoneKind) => void;
  move: (id: string, x: number, y: number) => void;
  resize: (id: string, width: number, height: number) => void;
  rotate: (id: string, rotation: QuarterTurn) => void;
  updateProperties: (id: string, patch: Partial<ObjectProperties>) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => void;
  undo: () => void;
  redo: () => void;
}
const HISTORY_LIMIT = 100;

export function createEditorStore(initial: Venue, makeId = () => crypto.randomUUID()) {
  return createStore<EditorState>((set, get) => {
    const snapshot = (): Snapshot => ({ venue: get().venue, selectedId: get().selectedId });
    const commit = (venue: Venue, selectedId = get().selectedId) => {
      if (JSON.stringify(venue) === JSON.stringify(get().venue)) return;
      const parsed = venueSchema.safeParse(venue);
      if (!parsed.success) return;
      set({ venue: parsed.data, selectedId, past: [...get().past, snapshot()].slice(-HISTORY_LIMIT), future: [] });
    };
    const change = (id: string, fn: (zone: Zone, venue: Venue) => Zone) => {
      const venue = get().venue;
      commit({ ...venue, zones: venue.zones.map(zone => zone.id === id ? fn(zone, venue) : zone) });
    };
    return {
      venue: initial, selectedId: null, past: [], future: [],
      select: id => set({ selectedId: id && get().venue.zones.some(z => z.id === id) ? id : null }),
      add: kind => {
        const venue = get().venue;
        const defaults = objectDefaults[kind];
        const zone = fitZone({
          ...defaults, id: makeId(), kind, rotationDegrees: 0,
          position: { x: (venue.widthMeters - defaults.widthMeters) / 2 + (venue.zones.length % 5) * 0.5, y: (venue.heightMeters - defaults.heightMeters) / 2 + (venue.zones.length % 5) * 0.5 },
        }, venue);
        commit({ ...venue, zones: [...venue.zones, zone] }, zone.id);
      },
      move: (id, x, y) => change(id, (zone, venue) => moveZone(zone, x, y, venue)),
      resize: (id, width, height) => change(id, (zone, venue) => resizeZone(zone, width, height, venue)),
      rotate: (id, rotation) => change(id, (zone, venue) => rotateZone(zone, rotation, venue)),
      updateProperties: (id, patch) => change(id, zone => ({ ...zone, ...patch })),
      remove: id => {
        const venue = get().venue;
        commit({ ...venue, zones: venue.zones.filter(z => z.id !== id), connections: venue.connections.filter(e => e.fromZoneId !== id && e.toZoneId !== id) }, get().selectedId === id ? null : get().selectedId);
      },
      duplicate: id => {
        const venue = get().venue;
        const original = venue.zones.find(z => z.id === id);
        if (!original) return;
        const copy = moveZone({ ...original, id: makeId(), name: original.name + " copy" }, original.position.x + 1, original.position.y + 1, venue);
        commit({ ...venue, zones: [...venue.zones, copy] }, copy.id);
      },
      undo: () => {
        const { past, future } = get();
        const last = past.at(-1);
        if (last) set({ ...last, past: past.slice(0, -1), future: [snapshot(), ...future] });
      },
      redo: () => {
        const { past, future } = get();
        const next = future[0];
        if (next) set({ ...next, past: [...past, snapshot()].slice(-HISTORY_LIMIT), future: future.slice(1) });
      },
    };
  });
}
export type EditorStore = ReturnType<typeof createEditorStore>;
