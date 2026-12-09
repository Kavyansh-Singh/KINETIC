import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findProject } from "@/lib/kinetic/projects";
import { SimulationPlayer } from "@/components/kinetic/simulator/player";

async function ProjectPlayback({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = await findProject(projectId);
  if (!project) notFound();
  return <><div><Link href="/simulator" className="text-sm text-cyan-400">Back to Simulator</Link><h1 className="mt-2 text-3xl font-bold">{project.name}</h1><p className="mt-1 text-sm text-slate-400">Saved project layout · <Link href={"/studio/" + project.id} className="text-cyan-400">Edit venue</Link></p></div><SimulationPlayer key={project.id} venue={project.venue} /></>;
}
export default function Page({ params }: { params: Promise<{ projectId: string }> }) {
  return <Suspense fallback={<p>Loading venue…</p>}><ProjectPlayback params={params} /></Suspense>;
}
