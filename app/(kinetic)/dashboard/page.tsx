import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProjectCard } from "@/components/kinetic/project-card";
import { CommandCentre } from "@/components/kinetic/command-centre";
import { createVenue } from "@/lib/kinetic/venue";
import { listProjects, VenueQueryError } from "@/lib/kinetic/projects";
import { createProject } from "./actions";

async function Projects({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const result = await listProjects().then(projects => ({ projects, failed: false })).catch(error => {
    if (!(error instanceof VenueQueryError)) throw error;
    return { projects: [], failed: true };
  });
  const { projects, failed } = result;
  return <section className="space-y-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">Project workspace</p><h1 className="mt-2 text-3xl font-bold">Dashboard</h1><p className="mt-1 text-sm text-slate-400">Create, manage and inspect your venue projects.</p></div>
    {params.error && <p role="alert" className="rounded border border-red-900 bg-red-950/40 p-3 text-sm text-red-200">Project action failed. Check your inputs, permissions and database setup.</p>}
    {failed ? <p role="alert" className="rounded-lg border border-red-900 p-4 text-sm text-red-200">Venue data is unavailable. Check the server terminal for the Supabase query error. Your existing data has not been modified.</p> : <><Card className="border-slate-800 bg-[#0c1420] p-4"><h2 className="mb-3 font-semibold">New Project</h2><form action={createProject} className="flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1 text-xs text-slate-400">Project name<input name="name" required maxLength={80} placeholder="Untitled venue" className="mt-1 block w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" /></label><label className="text-xs text-slate-400">Template<select name="template" className="mt-1 block rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"><option value="blank">Blank venue</option><option value="festival">Festival</option></select></label><Button className="bg-cyan-400 text-slate-950 hover:bg-cyan-300">New Project</Button></form></Card>
    <h2 className="font-semibold">Your projects <span className="text-slate-400">({projects.length})</span></h2>
    {projects.length ? <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{projects.map(project => <ProjectCard key={project.id} project={project} />)}</div> : <p className="rounded-lg border border-dashed border-slate-700 p-6 text-sm text-slate-400">No projects yet. Create a blank venue or start with the festival template.</p>}</>}
  </section>;
}
export default function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return <><Suspense fallback={<p>Loading projects…</p>}><Projects searchParams={searchParams} /></Suspense><CommandCentre venue={createVenue("festival")} sample /></>;
}
