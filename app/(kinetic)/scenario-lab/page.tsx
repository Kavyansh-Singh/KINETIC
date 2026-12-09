import { Suspense } from "react";
import Link from "next/link";
import { listProjects, VenueQueryError } from "@/lib/kinetic/projects";

async function Venues(){
  const projects=await listProjects().catch(error=>{if(!(error instanceof VenueQueryError))throw error;return null;});
  if(!projects)return <p role="alert" className="text-amber-300">Saved venues unavailable. Check the server terminal.</p>;
  return <div className="grid gap-3 md:grid-cols-2">{projects.filter(p=>!p.layoutIssue).map(p=><Link key={p.id} href={"/simulator/"+p.id+"#scenario-lab"} className="rounded-lg border border-slate-700 bg-[#0c1420] p-4 hover:border-cyan-600"><h2 className="font-semibold">{p.name}</h2><p className="text-xs text-slate-400">Open live simulator and clone a checkpoint</p></Link>)}
    {!projects.some(p=>!p.layoutIssue)&&<p className="text-sm text-slate-400">No compatible saved venues. <Link href="/dashboard" className="text-cyan-300">Create one in Dashboard.</Link></p>}
  </div>;
}
export default function Page(){
  return <section className="space-y-4"><div><p className="text-xs uppercase tracking-widest text-cyan-400">Compare interventions</p><h1 className="mt-2 text-3xl font-bold">Scenario Lab</h1><p className="mt-2 text-slate-400">Choose a saved venue. Start playback, then use Clone into Scenario Lab to pause the current state and compare alternate route policies. The comparison lives inside that same simulator so the main state is preserved. Opening a different venue starts a fresh run.</p></div><Suspense fallback={<p>Loading venues…</p>}><Venues/></Suspense></section>;
}
