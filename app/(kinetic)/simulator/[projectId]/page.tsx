import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findProject } from "@/lib/kinetic/projects";
import { SimulationPlayer } from "@/components/kinetic/simulator/player";

async function ProjectPlayback({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = await findProject(projectId);
  if (!project) notFound();
  if (project.layoutIssue) return <section className="space-y-4"><Link href="/simulator" className="text-cyan-300">Back to Simulator</Link><h1 className="text-3xl font-bold">{project.name}</h1><p role="alert" className="rounded-lg border border-amber-800 p-4 text-amber-200">{project.layoutIssue}</p></section>;
  return <><div><Link href="/simulator" className="text-sm text-cyan-400">Back to Simulator</Link><h1 className="mt-2 text-3xl font-bold">{project.name}</h1><p className="mt-1 text-sm text-slate-400">Live pedestrian simulation · <Link href={"/studio/" + project.id} className="text-cyan-400">Edit venue</Link></p></div><SimulationPlayer key={project.id + project.updatedAt} venue={project.venue} projectId={project.id} layoutVersion={project.updatedAt} /></>;
}
export default function Page({ params }: { params: Promise<{ projectId: string }> }) {
  return <Suspense fallback={<p>Loading venue…</p>}><ProjectPlayback params={params} /></Suspense>;
}
