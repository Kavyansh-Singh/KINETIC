"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useStore } from "zustand";
import { Save, Undo2, Redo2, Play, Plus, Copy, Trash2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { createEditorStore } from "@/lib/kinetic/editor/store";
import { objectDefaults, type Project, type ZoneKind } from "@/lib/kinetic/venue";
import { GRID_METERS } from "@/lib/kinetic/editor/geometry";
import { Properties } from "./properties";
import { useAutosave } from "./use-autosave";

const Canvas = dynamic(() => import("./canvas"), { ssr: false, loading: () => <p className="rounded-lg border border-slate-800 p-8 text-sm text-slate-400">Loading browser canvas…</p> });
const palette: ZoneKind[] = ["stage", "food-stall", "entry", "exit", "wall", "seating", "washroom"];
const saveLabels = { saved: "Saved", pending: "Unsaved changes", saving: "Saving…", failed: "Save failed" } as const;

export function StudioEditor({ project }: { project: Project }) {
  const [store] = useState(() => createEditorStore(project.venue));
  const { status, message, save } = useAutosave(store, project.id, project.updatedAt);
  const venue = useStore(store, s => s.venue);
  const selectedId = useStore(store, s => s.selectedId);
  const canUndo = useStore(store, s => s.past.length > 0);
  const canRedo = useStore(store, s => s.future.length > 0);
  const actions = store.getState();
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      const target = e.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const s = store.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); void save(); }
      else if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); s.redo(); }
      else if (mod && e.key.toLowerCase() === "d" && s.selectedId) { e.preventDefault(); s.duplicate(s.selectedId); }
      else if ((e.key === "Delete" || e.key === "Backspace") && s.selectedId) { e.preventDefault(); s.remove(s.selectedId); }
      else if (e.key === "Escape") s.select(null);
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [store, save]);

  return <section className="space-y-4" aria-label="Venue editor">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0c1420] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button className="bg-cyan-400 text-slate-950 hover:bg-cyan-300" onClick={() => void save()} disabled={status === "saving"}><Save /> Save</Button>
        <Button variant="outline" disabled={!canUndo} onClick={actions.undo}><Undo2 /> Undo</Button>
        <Button variant="outline" disabled={!canRedo} onClick={actions.redo}><Redo2 /> Redo</Button>
        {status === "saved" ? <Button variant="outline" asChild><Link href={"/simulator/" + project.id}><Play /> Simulate</Link></Button> : <Button variant="outline" disabled title="Save the current layout before opening the simulator"><Play /> Simulate</Button>}
      </div>
      <p role="status" aria-live="polite" className={status === "failed" ? "text-sm text-red-300" : status === "saved" ? "text-sm text-emerald-300" : "text-sm text-amber-300"}>{saveLabels[status]}</p>
      <p className="w-full text-xs text-slate-400">Autosave on · Save changes before opening simulation</p>
      {message && <p role="alert" className="w-full text-sm text-red-300">{message}</p>}
    </div>
    <div className="grid min-w-0 gap-4 2xl:grid-cols-[190px_minmax(0,1fr)_250px] xl:grid-cols-[160px_minmax(0,1fr)_220px]">
      <aside className="min-w-0 rounded-xl border border-slate-800 bg-[#0c1420] p-4"><h2 className="mb-3 font-semibold">Object palette</h2><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-1">{palette.map(kind => <Button key={kind} variant="outline" className="justify-start px-2" onClick={() => actions.add(kind)} disabled={venue.zones.length >= 1000}><Plus />{objectDefaults[kind].name}</Button>)}</div>
        <h3 className="mb-2 mt-6 text-xs uppercase tracking-wider text-slate-400">Objects ({venue.zones.length})</h3><div className="max-h-64 space-y-1 overflow-y-auto">{venue.zones.map(zone => <button key={zone.id} type="button" aria-pressed={zone.id === selectedId} className={`block w-full truncate rounded px-2 py-2 text-left text-sm ${zone.id === selectedId ? "bg-cyan-400/15 text-cyan-300" : "text-slate-300 hover:bg-slate-800"}`} onClick={() => actions.select(zone.id)}>{zone.name}</button>)}</div>
      </aside>
      <div className="min-w-0 space-y-3 rounded-xl border border-slate-800 bg-[#0c1420] p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Venue canvas</h2><span className="text-xs text-slate-400">{venue.widthMeters} × {venue.heightMeters} m · {GRID_METERS} m snap</span></div>
        <Canvas store={store} />
        <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" disabled={!selectedId} onClick={() => selectedId && actions.duplicate(selectedId)}><Copy /> Duplicate</Button><Button size="sm" variant="outline" disabled={!selectedId} onClick={() => selectedId && actions.remove(selectedId)}><Trash2 /> Delete</Button></div>
        <p className="text-xs leading-relaxed text-slate-400">Click or tap to select, drag to move, and drag the cyan lower-right handle to resize. Rotation and numerical dimensions are in Properties. Objects stay inside venue bounds; overlap is allowed at this stage.</p>
      </div>
      <Properties store={store} />
    </div>
  </section>;
}
