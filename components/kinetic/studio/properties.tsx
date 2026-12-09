"use client";
import { useState } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import type { EditorStore, ObjectProperties } from "@/lib/kinetic/editor/store";
import type { QuarterTurn, Zone } from "@/lib/kinetic/venue";

const fieldClass = "mt-1 w-full min-w-0 rounded-md border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white";
function NumericField({ label, value, onCommit, step = 0.5, min = 0 }: { label: string; value: number; onCommit: (value: number) => void; step?: number; min?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <label className="block text-xs text-slate-400">{label}
    <input className={fieldClass} type="number" min={min} step={step} value={draft ?? String(value)}
      onChange={e => setDraft(e.target.value)}
      onBlur={() => { if (draft !== null && draft.trim() !== "") { const n = Number(draft); if (Number.isFinite(n) && n >= min) onCommit(step === 1 ? Math.round(n) : n); } setDraft(null); }}
      onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setDraft(null); } }} />
  </label>;
}
function NameField({ zone, store }: { zone: Zone; store: EditorStore }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <label className="block text-xs text-slate-400">Object name<input className={fieldClass} maxLength={80} value={draft ?? zone.name} onChange={e => setDraft(e.target.value)} onBlur={() => { if (draft?.trim()) store.getState().updateProperties(zone.id, { name: draft.trim() }); setDraft(null); }} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>;
}

const simulationFields: { key: Exclude<keyof ObjectProperties, "name">; label: string; step: number }[] = [
  { key: "capacity", label: "Capacity (people)", step: 1 },
  { key: "serviceRatePerMinute", label: "Service rate (people/min)", step: 0.1 },
  { key: "arrivalRatePerMinute", label: "Arrival rate (people/min)", step: 0.1 },
  { key: "attractionWeight", label: "Attraction weight", step: 0.1 },
  { key: "dwellTimeSeconds", label: "Dwell time (seconds)", step: 1 },
];

function SelectedProperties({ zone, store }: { zone: Zone; store: EditorStore }) {
  const actions = store.getState();
  return <div className="space-y-4">
    <NameField zone={zone} store={store} />
    <p className="text-xs uppercase tracking-wider text-cyan-400">{zone.kind.replaceAll("-", " ")}</p>
    <div className="grid grid-cols-2 gap-2">
      <NumericField label="X (m)" value={zone.position.x} onCommit={x => actions.move(zone.id, x, zone.position.y)} />
      <NumericField label="Y (m)" value={zone.position.y} onCommit={y => actions.move(zone.id, zone.position.x, y)} />
      <NumericField label="Width (m)" min={0.01} value={zone.widthMeters} onCommit={w => actions.resize(zone.id, w, zone.heightMeters)} />
      <NumericField label="Height (m)" min={0.01} value={zone.heightMeters} onCommit={h => actions.resize(zone.id, zone.widthMeters, h)} />
    </div>
    <label className="block text-xs text-slate-400">Rotation<select className={fieldClass} value={zone.rotationDegrees} onChange={e => actions.rotate(zone.id, Number(e.target.value) as QuarterTurn)}>{[0, 90, 180, 270].map(n => <option key={n} value={n}>{n}°</option>)}</select></label>
    <div className="border-t border-slate-800 pt-4"><h3 className="mb-1 text-sm font-semibold">Simulation properties</h3><p className="mb-3 text-xs text-slate-500">Editable assumptions, not measured values. Zero means disabled or not applicable.</p><div className="space-y-3">{simulationFields.map(field => <NumericField key={field.key} label={field.label} step={field.step} value={zone[field.key]} onCommit={value => actions.updateProperties(zone.id, { [field.key]: value })} />)}</div></div>
    <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-4"><Button size="sm" variant="outline" onClick={() => actions.duplicate(zone.id)}>Duplicate</Button><Button size="sm" variant="destructive" onClick={() => actions.remove(zone.id)}>Delete</Button></div>
  </div>;
}
export function Properties({ store }: { store: EditorStore }) {
  const zone = useStore(store, s => s.venue.zones.find(z => z.id === s.selectedId));
  return <aside className="min-w-0 rounded-xl border border-slate-800 bg-[#0c1420] p-4"><h2 className="mb-4 font-semibold">Object properties</h2>{zone ? <SelectedProperties key={zone.id} zone={zone} store={store} /> : <p className="text-sm text-slate-400">Select an object on the canvas or from the object list.</p>}</aside>;
}
