import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { findProject } from "@/lib/kinetic/projects";
import { CommandCentre } from "@/components/kinetic/command-centre";

async function Studio({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = await findProject(projectId);
  if (!project) notFound();
  return <><div><Link href="/dashboard" className="text-sm text-cyan-400">Back to projects</Link><h1 className="mt-3 text-3xl font-bold">{project.name}</h1><p className="mt-1 text-sm text-slate-400">{project.simulationCount} saved simulations · Studio preview</p></div><CommandCentre venue={project.venue} /></>;
}
export default function Page({ params }: { params: Promise<{ projectId: string }> }) {
  return <Suspense fallback={<p>Loading studio…</p>}><Studio params={params} /></Suspense>;
}
