import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { findProject } from "@/lib/kinetic/projects";
import { StudioEditor } from "@/components/kinetic/studio/editor";

async function Studio({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = await findProject(projectId);
  if (!project) notFound();
  if (project.layoutIssue) return <section className="space-y-4"><Link href="/dashboard" className="text-cyan-300">Back to projects</Link><h1 className="text-3xl font-bold">{project.name}</h1><p role="alert" className="rounded-lg border border-amber-800 p-4 text-amber-200">{project.layoutIssue} Create a new blank or festival venue, or migrate this layout with the database team.</p></section>;
  return <><div><Link href="/dashboard" className="text-sm text-cyan-400">Back to projects</Link><h1 className="mt-3 text-3xl font-bold">{project.name}</h1><p className="mt-1 text-sm text-slate-400">{project.simulationCount} saved simulations · Venue editor</p><Link href={"/simulator/" + project.id} className="mt-2 inline-block text-sm text-cyan-400">Open saved venue playback preview</Link></div><StudioEditor key={project.id} project={project} /></>;
}
export default function Page({ params }: { params: Promise<{ projectId: string }> }) {
  return <Suspense fallback={<p>Loading studio…</p>}><Studio params={params} /></Suspense>;
}
