import { Suspense } from "react";
import Link from "next/link";
import { SimulationPlayer } from "@/components/kinetic/simulator/player";
import { listProjects, VenueQueryError } from "@/lib/kinetic/projects";
import { createVenue } from "@/lib/kinetic/venue";

async function ProjectPicker() {
  const projects = await listProjects().catch(error => {
    if (!(error instanceof VenueQueryError)) throw error;
    return null;
  });
  if (!projects) return <p role="alert" className="rounded-lg border border-red-900 p-4 text-sm text-red-200">Saved venues are unavailable. The renderer fixture below can still be used. Check the server terminal for the Supabase query error.</p>;
  return <section className="rounded-xl border border-slate-800 bg-[#0c1420] p-4"><h2 className="font-semibold">Your venues</h2><p className="mt-1 text-sm text-slate-400">Open a saved venue in the live pedestrian player.</p>
    {projects.length ? <div className="mt-3 flex flex-wrap gap-2">{projects.map(project => <Link key={project.id} href={"/simulator/" + project.id} className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-cyan-300 hover:bg-slate-800">{project.name}</Link>)}</div> : <p className="mt-3 text-sm text-slate-400">No projects yet. <Link href="/dashboard" className="text-cyan-300">Create a project</Link>.</p>}
  </section>;
}
export default function Page() {
  return <><div><p className="text-xs uppercase tracking-widest text-cyan-400">KINETIC playback</p><h1 className="mt-2 text-3xl font-bold">Simulator</h1><p className="mt-1 text-sm text-slate-400">Inspect engine state, density and movement.</p></div>
    <Suspense fallback={<p>Loading projects…</p>}><ProjectPicker /></Suspense>
    <div className="rounded-lg border border-amber-800/60 bg-amber-950/20 p-4 text-sm text-amber-200"><strong>Renderer development fixture.</strong> This scripted festival recording is provided only to exercise playback and overlays. It is not an actual pedestrian model, camera feed or AI prediction.</div>
    <SimulationPlayer venue={createVenue("festival")} fixture />
  </>;
}
