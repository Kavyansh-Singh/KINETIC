import { Suspense, type ReactNode } from "react";
import { KineticShell } from "@/components/kinetic/shell";
import { requireUser } from "@/lib/kinetic/projects";
import { LogoutButton } from "@/components/logout-button";

async function Account() {
  const { user } = await requireUser();
  return <><span className="hidden max-w-44 truncate text-xs text-slate-400 sm:block">{user.email}</span><LogoutButton /></>;
}
async function Workspace({ children }: { children: ReactNode }) {
  await requireUser();
  return <KineticShell account={<Suspense fallback={null}><Account /></Suspense>}>{children}</KineticShell>;
}
export default function Layout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-slate-950 p-8 text-slate-300">Loading workspace…</div>}><Workspace>{children}</Workspace></Suspense>;
}
