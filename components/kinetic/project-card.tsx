import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { VenueMap } from "./venue-map";
import type { Project } from "@/lib/kinetic/venue";
import { renameProject, duplicateProject, deleteProject } from "@/app/(kinetic)/dashboard/actions";

export function ProjectCard({ project }: { project: Project }) {
  return <Card className="space-y-3 border-slate-800 bg-[#0c1420] p-4">
    {project.layoutIssue ? <p role="status" className="rounded-lg border border-amber-800 p-3 text-xs text-amber-200">{project.layoutIssue}</p> : <Link href={"/studio/" + project.id} aria-label={"Open " + project.name}><VenueMap venue={project.venue} compact /></Link>}
    <h3 className="break-words text-lg font-semibold">{project.name}</h3>
    <p className="text-xs text-slate-400">Modified {new Date(project.updatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC · {project.simulationCount} simulations</p>
    <div className="flex flex-wrap gap-2"><Button asChild size="sm" className="bg-cyan-400 text-slate-950 hover:bg-cyan-300"><Link href={"/studio/" + project.id}>Open</Link></Button><form action={duplicateProject}><input type="hidden" name="id" value={project.id} /><Button size="sm" variant="outline" disabled={!!project.layoutIssue}>Duplicate</Button></form></div>
    <details className="rounded border border-slate-800 p-2 text-sm"><summary className="cursor-pointer text-slate-300">Rename / Delete</summary>
      <form action={renameProject} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="id" value={project.id} /><input aria-label="New project name" name="name" required maxLength={80} defaultValue={project.name} className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1" /><Button size="sm" variant="outline">Rename</Button></form>
      <form action={deleteProject} className="mt-4 space-y-2 border-t border-slate-800 pt-3"><input type="hidden" name="id" value={project.id} /><label className="flex gap-2 text-xs text-slate-400"><input type="checkbox" name="confirm" value="yes" required /> Permanently delete venue and associated zones, runs, telemetry, predictions, alerts and interventions</label><Button size="sm" variant="destructive">Delete</Button></form>
    </details>
  </Card>;
}
