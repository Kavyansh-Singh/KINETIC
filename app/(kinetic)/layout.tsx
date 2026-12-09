import { Suspense, type ReactNode } from "react";
import { KineticShell } from "@/components/kinetic/shell";
import { requireUser } from "@/lib/kinetic/projects";
import { LogoutButton } from "@/components/logout-button";
import { hasEnvVars } from "@/lib/utils";
import Link from "next/link";

async function Account() {
  const { user } = await requireUser();
  return <><span className="hidden max-w-44 truncate text-xs text-slate-400 sm:block">{user.email}</span><LogoutButton /></>;
}
async function Workspace({ children }: { children: ReactNode }) {
  await requireUser();
  return <KineticShell account={<Suspense fallback={null}><Account /></Suspense>}>{children}</KineticShell>;
}
export default function Layout({ children }: { children: ReactNode }) {
  if (!hasEnvVars) return <main className="min-h-screen bg-slate-950 p-8 text-slate-100"><h1 className="text-2xl font-bold">Configure Supabase</h1><p className="mt-3 text-slate-300">Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local and restart the server.</p><Link href="/" className="mt-4 inline-block text-cyan-300">Back to KINETIC</Link></main>;
  return <Suspense fallback={<div className="min-h-screen bg-slate-950 p-8 text-slate-300">Loading workspace…</div>}><Workspace>{children}</Workspace></Suspense>;
}
