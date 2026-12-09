import Link from "next/link";
import { Suspense } from "react";
import { Activity, Map, BarChart3 } from "lucide-react";
import { AuthButton } from "@/components/auth-button";
import { Button } from "@/components/ui/button";
import { hasEnvVars } from "@/lib/utils";

export default function Home() {
  return <main className="dark min-h-screen bg-[#080d16] text-slate-100">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-5 sm:px-10">
      <Link href="/" className="flex items-center gap-3 font-bold tracking-widest"><span className="grid size-10 place-items-center rounded-lg bg-cyan-400 text-slate-950"><Activity /></span>KINETIC</Link>
      {hasEnvVars ? <Suspense fallback={<span className="text-sm text-slate-400">Checking session…</span>}><AuthButton /></Suspense> : <span className="text-sm text-amber-300">Database configuration required</span>}
    </header>
    <div className="mx-auto max-w-6xl px-5 py-16 sm:px-10 sm:py-24">
      <p className="text-xs font-semibold uppercase tracking-[.25em] text-cyan-400">Crowd intelligence workspace</p>
      <h1 className="mt-5 max-w-3xl text-5xl font-bold leading-tight sm:text-7xl">Plan venues.<br />Explore crowd movement.</h1>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-400">Design spatial layouts, inspect simulation playback and develop data-driven crowd analytics in one workspace.</p>
      {hasEnvVars ? <div className="mt-8 flex flex-wrap gap-3"><Button asChild size="lg" className="bg-cyan-400 text-slate-950 hover:bg-cyan-300"><Link href="/dashboard">Open dashboard</Link></Button><Button asChild size="lg" variant="outline"><Link href="/simulator">Simulator</Link></Button></div> : <p className="mt-8 rounded-lg border border-amber-800 bg-amber-950/30 p-4 text-sm text-amber-200">Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local, then restart Next.js. No secret or service-role key is needed.</p>}
      <div className="mt-14 grid gap-4 md:grid-cols-3">
        {[{ title: "Venue Studio", description: "Create and edit structured venue layouts.", Icon: Map }, { title: "Simulation playback", description: "Inspect pedestrians, queues and density overlays.", Icon: Activity }, { title: "Analytics workspace", description: "Prepare for connected telemetry and model results.", Icon: BarChart3 }].map(({ title, description, Icon }) => <section key={title} className="rounded-xl border border-slate-800 bg-[#0c1420] p-6"><Icon className="mb-4 text-cyan-400" /><h2 className="font-semibold">{title}</h2><p className="mt-2 text-sm text-slate-400">{description}</p></section>)}
      </div>
      <p className="mt-8 text-xs text-slate-500">Development prototype. Simulation outputs are not certified crowd-safety guidance.</p>
    </div>
  </main>;
}
